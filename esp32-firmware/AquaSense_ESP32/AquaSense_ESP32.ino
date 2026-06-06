/*
  AquaSense ESP32 main firmware

  Restored stable version for the main AquaSense prototype.

  Hardware:
  - ESP32 Dev Module
  - TCS34725 RGB color sensor on I2C
  - DS18B20 temperature sensor on OneWire
  - Analog TDS sensor on ESP32 ADC1 pin
  - NEO-8M GPS module on UART2

  This sketch reads sensor values and uploads JSON to the AquaSense Netlify
  endpoint used by the web application.
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <Adafruit_TCS34725.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <TinyGPSPlus.h>
#include "config.h"

#ifndef TDS_PIN
#define TDS_PIN 34
#endif

#ifndef ONE_WIRE_BUS
#define ONE_WIRE_BUS 5
#endif

#ifndef UPLOAD_INTERVAL_MS
#define UPLOAD_INTERVAL_MS 3000
#endif

#ifndef TDS_CALIBRATION_FACTOR
#define TDS_CALIBRATION_FACTOR 1.0
#endif

#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
#define GPS_BAUD 9600
#define ADC_REFERENCE_VOLTAGE 3.3
#define ADC_RESOLUTION 4095.0
#define TDS_SAMPLE_COUNT 20
#define RGB_SAMPLE_COUNT 3
#define TDS_ZERO_WARNING_THRESHOLD 5

const int TDS_ADC_PINS[] = {32, 33, 34, 35, 36, 39};
const int TDS_ADC_PIN_COUNT = sizeof(TDS_ADC_PINS) / sizeof(TDS_ADC_PINS[0]);

struct RgbReading {
  uint16_t red;
  uint16_t green;
  uint16_t blue;
  uint16_t clear;
};

Adafruit_TCS34725 tcs = Adafruit_TCS34725(
  TCS34725_INTEGRATIONTIME_154MS,
  TCS34725_GAIN_4X
);

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature temperatureSensor(&oneWire);
TinyGPSPlus gps;
HardwareSerial gpsSerial(2);

bool tcsReady = false;
unsigned long lastUploadMs = 0;
int activeTdsPin = TDS_PIN;

String jsonEscape(const String &value) {
  String escaped = "";
  for (size_t i = 0; i < value.length(); i++) {
    char c = value.charAt(i);
    if (c == '"' || c == '\\') {
      escaped += '\\';
    }
    escaped += c;
  }
  return escaped;
}

float clampFloat(float value, float minimum, float maximum) {
  if (value < minimum) {
    return minimum;
  }
  if (value > maximum) {
    return maximum;
  }
  return value;
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 20000) {
    Serial.print(".");
    delay(500);
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.println("WiFi connected");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println();
    Serial.println("WiFi connection failed");
  }
}

void scanI2CBus() {
  byte foundCount = 0;

  Serial.println("Scanning I2C bus on SDA GPIO21 and SCL GPIO22...");
  for (byte address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    byte error = Wire.endTransmission();
    if (error == 0) {
      Serial.print("I2C device found at 0x");
      if (address < 16) {
        Serial.print("0");
      }
      Serial.println(address, HEX);
      foundCount++;
    }
  }

  if (foundCount == 0) {
    Serial.println("No I2C devices found. Check TCS34725 VIN, GND, SDA, and SCL.");
  } else {
    Serial.println("TCS34725 normally appears at address 0x29.");
  }
}

float readTemperatureC() {
  temperatureSensor.requestTemperatures();
  float temperatureC = temperatureSensor.getTempCByIndex(0);

  if (temperatureC == DEVICE_DISCONNECTED_C || isnan(temperatureC)) {
    Serial.println("DS18B20 not detected. Using fallback 25.00 C.");
    return 25.0;
  }

  return temperatureC;
}

int readTdsRaw(int pin) {
  long total = 0;
  for (int i = 0; i < TDS_SAMPLE_COUNT; i++) {
    total += analogRead(pin);
    delay(10);
  }
  return total / TDS_SAMPLE_COUNT;
}

int scanTdsPins(bool switchToSignalPin) {
  int bestPin = TDS_PIN;
  int bestRaw = -1;

  Serial.println("TDS ADC scan. Move TDS AOUT to the GPIO that shows voltage.");
  for (int i = 0; i < TDS_ADC_PIN_COUNT; i++) {
    int pin = TDS_ADC_PINS[i];
    int raw = readTdsRaw(pin);
    float voltage = raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;

    Serial.print("  GPIO");
    Serial.print(pin);
    Serial.print(" raw=");
    Serial.print(raw);
    Serial.print(" voltage=");
    Serial.print(voltage, 3);
    Serial.println(" V");

    if (raw > bestRaw) {
      bestRaw = raw;
      bestPin = pin;
    }
  }

  Serial.print("Best TDS ADC pin: GPIO");
  Serial.print(bestPin);
  Serial.print(" raw=");
  Serial.println(bestRaw);

  if (switchToSignalPin && bestRaw >= TDS_ZERO_WARNING_THRESHOLD) {
    activeTdsPin = bestPin;
    Serial.print("Using GPIO");
    Serial.print(activeTdsPin);
    Serial.println(" for TDS reading.");
  }

  if (bestRaw < TDS_ZERO_WARNING_THRESHOLD) {
    Serial.println("All ADC pins are reading 0. TDS AOUT is not reaching ESP32.");
  }

  return bestRaw;
}

float calculateTdsPpm(int raw, float temperatureC) {
  float voltage = raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;
  float compensationCoefficient = 1.0 + 0.02 * (temperatureC - 25.0);
  float compensationVoltage = voltage / compensationCoefficient;

  float tdsPpm = (133.42 * compensationVoltage * compensationVoltage * compensationVoltage
                 - 255.86 * compensationVoltage * compensationVoltage
                 + 857.39 * compensationVoltage) * 0.5 * TDS_CALIBRATION_FACTOR;

  if (tdsPpm < 0) {
    return 0;
  }
  return tdsPpm;
}

float readTdsPpm(float temperatureC) {
  int raw = readTdsRaw(activeTdsPin);

  if (raw < TDS_ZERO_WARNING_THRESHOLD) {
    scanTdsPins(true);
    raw = readTdsRaw(activeTdsPin);
  }

  float voltage = raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;
  float tdsPpm = calculateTdsPpm(raw, temperatureC);

  Serial.print("TDS GPIO");
  Serial.print(activeTdsPin);
  Serial.print(" raw=");
  Serial.print(raw);
  Serial.print(" voltage=");
  Serial.print(voltage, 3);
  Serial.print(" V ppm=");
  Serial.println(tdsPpm, 2);

  if (raw < TDS_ZERO_WARNING_THRESHOLD) {
    Serial.print("TDS raw is 0. Check AOUT wire to GPIO");
    Serial.print(activeTdsPin);
    Serial.println(", VCC, GND, and probe in water.");
  }

  return tdsPpm;
}

RgbReading readRgbAveraged() {
  uint32_t redTotal = 0;
  uint32_t greenTotal = 0;
  uint32_t blueTotal = 0;
  uint32_t clearTotal = 0;

  for (int i = 0; i < RGB_SAMPLE_COUNT; i++) {
    uint16_t red = 0;
    uint16_t green = 0;
    uint16_t blue = 0;
    uint16_t clear = 0;

    tcs.getRawData(&red, &green, &blue, &clear);
    redTotal += red;
    greenTotal += green;
    blueTotal += blue;
    clearTotal += clear;
    delay(180);
  }

  RgbReading reading;
  reading.red = redTotal / RGB_SAMPLE_COUNT;
  reading.green = greenTotal / RGB_SAMPLE_COUNT;
  reading.blue = blueTotal / RGB_SAMPLE_COUNT;
  reading.clear = clearTotal / RGB_SAMPLE_COUNT;
  return reading;
}

float reflectionPercent(uint16_t value, uint16_t clear) {
  if (clear == 0) {
    return 0;
  }
  return clampFloat((float)value / clear * 100.0, 0.0, 100.0);
}

float estimateChlorophyllPercent(const RgbReading &rgb) {
  if (rgb.clear == 0) {
    return 0;
  }

  float redPercent = reflectionPercent(rgb.red, rgb.clear);
  float greenPercent = reflectionPercent(rgb.green, rgb.clear);
  float bluePercent = reflectionPercent(rgb.blue, rgb.clear);
  float greenDominance = greenPercent - ((redPercent + bluePercent) / 2.0);

  return clampFloat(greenDominance, 0.0, 100.0);
}

void readGpsForAWhile() {
  unsigned long started = millis();
  while (millis() - started < 1200) {
    while (gpsSerial.available() > 0) {
      gps.encode(gpsSerial.read());
    }
  }
}

void uploadReading() {
  connectWiFi();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Upload stopped: WiFi is not connected.");
    return;
  }

  RgbReading rgb = {0, 0, 0, 0};
  if (tcsReady) {
    rgb = readRgbAveraged();
  } else {
    Serial.println("TCS34725 not found. Uploading zero RGB values.");
  }

  float temperatureC = readTemperatureC();
  float tdsPpm = readTdsPpm(temperatureC);
  float chlorophyllPercent = tcsReady ? estimateChlorophyllPercent(rgb) : 0;

  Serial.println("AquaSense sensor values:");
  Serial.print("RGB raw R/G/B/C: ");
  Serial.print(rgb.red);
  Serial.print("/");
  Serial.print(rgb.green);
  Serial.print("/");
  Serial.print(rgb.blue);
  Serial.print("/");
  Serial.println(rgb.clear);
  Serial.print("Temperature C: ");
  Serial.println(temperatureC, 2);
  Serial.print("TDS ppm: ");
  Serial.println(tdsPpm, 2);
  Serial.print("Chlorophyll estimate %: ");
  Serial.println(chlorophyllPercent, 2);

  readGpsForAWhile();
  bool hasLocation = gps.location.isValid();

  String payload = "{";
  payload += "\"device_id\":\"" + jsonEscape(AQUASENSE_DEVICE_ID) + "\",";
  payload += "\"user_unique_id\":\"" + jsonEscape(AQUASENSE_USER_UNIQUE_ID) + "\",";
  payload += "\"rgb_red\":" + String(rgb.red) + ",";
  payload += "\"rgb_green\":" + String(rgb.green) + ",";
  payload += "\"rgb_blue\":" + String(rgb.blue) + ",";
  payload += "\"rgb_clear\":" + String(rgb.clear) + ",";
  payload += "\"temperature_c\":" + String(temperatureC, 2) + ",";
  payload += "\"tds_ppm\":" + String(tdsPpm, 2) + ",";
  payload += "\"chlorophyll_percent\":" + String(chlorophyllPercent, 2) + ",";
  payload += "\"latitude\":";
  payload += hasLocation ? String(gps.location.lat(), 6) : "null";
  payload += ",\"longitude\":";
  payload += hasLocation ? String(gps.location.lng(), 6) : "null";
  payload += ",\"gps_satellites\":";
  payload += gps.satellites.isValid() ? String(gps.satellites.value()) : "null";
  payload += "}";

  Serial.println("Uploading AquaSense payload:");
  Serial.println(payload);

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.begin(client, AQUASENSE_ENDPOINT);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-secret", DEVICE_SHARED_SECRET);

  int statusCode = http.POST(payload);
  String response = http.getString();

  Serial.print("POST status: ");
  Serial.println(statusCode);
  if (statusCode == 200) {
    Serial.println("Upload success. Check AquaSense website dashboard.");
  } else {
    Serial.println("Upload failed. Response:");
  }
  Serial.println(response);

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(700);

  Serial.println();
  Serial.println("AquaSense main firmware restored stable version");

  Wire.begin(21, 22);
  temperatureSensor.begin();
  gpsSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

  analogReadResolution(12);
  for (int i = 0; i < TDS_ADC_PIN_COUNT; i++) {
    analogSetPinAttenuation(TDS_ADC_PINS[i], ADC_11db);
    pinMode(TDS_ADC_PINS[i], INPUT);
  }
  activeTdsPin = TDS_PIN;

  Serial.print("TDS sensor AOUT pin: GPIO");
  Serial.println(TDS_PIN);
  Serial.println("Safe TDS ADC pins with WiFi: GPIO32, GPIO33, GPIO34, GPIO35, GPIO36, GPIO39.");
  scanTdsPins(true);
  Serial.print("DS18B20 sensors found: ");
  Serial.println(temperatureSensor.getDeviceCount());

  scanI2CBus();
  tcsReady = tcs.begin();
  Serial.println(tcsReady ? "TCS34725 found" : "TCS34725 not found");

  connectWiFi();
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (lastUploadMs == 0 || millis() - lastUploadMs >= UPLOAD_INTERVAL_MS) {
    lastUploadMs = millis();
    uploadReading();
  }
}
