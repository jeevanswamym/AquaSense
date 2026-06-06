/*
  AquaSense accurate reading firmware

  Folder/file name: accure/accure.ino

  Improvements in this version:
  - Averaged true RGB readings from TCS34725
  - No artificial RGB increase or fixed percentage boost
  - Median-filtered TDS ADC readings
  - TDS ADC pin scan for checking wiring
  - DS18B20 temperature compensation for TDS
  - Same JSON upload format as the AquaSense website backend

  Important:
  Copy config.h.example to config.h in this same accure folder before uploading.
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <Adafruit_TCS34725.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <TinyGPSPlus.h>

#if __has_include("config.h")
#include "config.h"
#else
#error "Copy config.h.example to config.h inside esp32-firmware/accure before uploading."
#endif

#ifndef TDS_PIN
#define TDS_PIN 32
#endif

#ifndef ONE_WIRE_BUS
#define ONE_WIRE_BUS 5
#endif

#ifndef UPLOAD_INTERVAL_MS
#define UPLOAD_INTERVAL_MS 30000
#endif

#ifndef TDS_DEBUG_INTERVAL_MS
#define TDS_DEBUG_INTERVAL_MS 2000
#endif

#ifndef GPS_RX_PIN
#define GPS_RX_PIN 16
#endif

#ifndef GPS_TX_PIN
#define GPS_TX_PIN 17
#endif

#ifndef GPS_BAUD
#define GPS_BAUD 9600
#endif

#ifndef ADC_REFERENCE_VOLTAGE
#define ADC_REFERENCE_VOLTAGE 3.3
#endif

#ifndef ADC_RESOLUTION
#define ADC_RESOLUTION 4095.0
#endif

#ifndef TDS_SAMPLE_COUNT
#define TDS_SAMPLE_COUNT 31
#endif

#ifndef RGB_SAMPLE_COUNT
#define RGB_SAMPLE_COUNT 5
#endif

#ifndef TDS_ZERO_WARNING_THRESHOLD
#define TDS_ZERO_WARNING_THRESHOLD 5
#endif

#ifndef TDS_PIN_AUTO_DETECT
#define TDS_PIN_AUTO_DETECT 0
#endif

#ifndef TDS_CALIBRATION_FACTOR
#define TDS_CALIBRATION_FACTOR 1.0
#endif

#ifndef CHLOROPHYLL_CALIBRATION_GAIN
#define CHLOROPHYLL_CALIBRATION_GAIN 100.0
#endif

#ifndef CHLOROPHYLL_CALIBRATION_OFFSET
#define CHLOROPHYLL_CALIBRATION_OFFSET 0.0
#endif

const char FIRMWARE_VERSION[] = "AquaSense accure true-value live-TDS v2";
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
int activeTdsPin = TDS_PIN;
unsigned long lastUploadMs = 0;
unsigned long lastTdsDebugMs = 0;

float clampFloat(float value, float minimum, float maximum) {
  if (value < minimum) {
    return minimum;
  }
  if (value > maximum) {
    return maximum;
  }
  return value;
}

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
    Serial.println("\nWiFi connected");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi connection failed");
  }
}

void scanI2CBus() {
  byte foundCount = 0;

  Serial.println("Scanning I2C bus on ESP32 SDA GPIO21 and SCL GPIO22...");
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
    Serial.println("No I2C devices found. Check TCS34725 wiring.");
  }
}

float readTemperatureC() {
  temperatureSensor.requestTemperatures();
  float temperatureC = temperatureSensor.getTempCByIndex(0);

  if (temperatureC == DEVICE_DISCONNECTED_C || isnan(temperatureC)) {
    Serial.println("DS18B20 not detected. Using fallback 25.00 C for compensation.");
    return 25.0;
  }

  return temperatureC;
}

int readMedianAnalog(int pin) {
  int samples[TDS_SAMPLE_COUNT];

  for (int i = 0; i < TDS_SAMPLE_COUNT; i++) {
    samples[i] = analogRead(pin);
    delay(8);
  }

  for (int i = 1; i < TDS_SAMPLE_COUNT; i++) {
    int key = samples[i];
    int j = i - 1;
    while (j >= 0 && samples[j] > key) {
      samples[j + 1] = samples[j];
      j--;
    }
    samples[j + 1] = key;
  }

  return samples[TDS_SAMPLE_COUNT / 2];
}

int detectBestTdsPin() {
  int bestPin = TDS_PIN;
  int bestRaw = -1;

  Serial.println("TDS ADC scan for wiring check:");
  for (int i = 0; i < TDS_ADC_PIN_COUNT; i++) {
    int pin = TDS_ADC_PINS[i];
    analogSetPinAttenuation(pin, ADC_11db);
    int raw = readMedianAnalog(pin);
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

  Serial.print("Highest ADC pin during scan: GPIO");
  Serial.print(bestPin);
  Serial.print(" raw=");
  Serial.println(bestRaw);
  return bestPin;
}

float readTdsPpm(float temperatureC) {
  int raw = readMedianAnalog(activeTdsPin);

  if (raw < TDS_ZERO_WARNING_THRESHOLD) {
    int bestPin = detectBestTdsPin();
#if TDS_PIN_AUTO_DETECT
    activeTdsPin = bestPin;
    raw = readMedianAnalog(activeTdsPin);
#else
    Serial.print("Using configured TDS pin GPIO");
    Serial.print(activeTdsPin);
    Serial.println(". Set TDS_PIN to the GPIO with non-zero voltage.");
#endif
  }

  float voltage = raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;
  float compensationCoefficient = 1.0 + 0.02 * (temperatureC - 25.0);
  float compensationVoltage = voltage / compensationCoefficient;

  float tdsPpm = (133.42 * compensationVoltage * compensationVoltage * compensationVoltage
                 - 255.86 * compensationVoltage * compensationVoltage
                 + 857.39 * compensationVoltage) * 0.5 * TDS_CALIBRATION_FACTOR;

  if (tdsPpm < 0) {
    tdsPpm = 0;
  }

  Serial.print("TDS raw=");
  Serial.print(raw);
  Serial.print(" GPIO");
  Serial.print(activeTdsPin);
  Serial.print(" voltage=");
  Serial.print(voltage, 3);
  Serial.print(" V compensated=");
  Serial.print(compensationVoltage, 3);
  Serial.print(" V ppm=");
  Serial.println(tdsPpm, 1);

  if (raw < TDS_ZERO_WARNING_THRESHOLD) {
    Serial.println("TDS is still 0. Check AOUT, GND, VCC, probe cable, and water contact.");
  }

  return tdsPpm;
}

float calculateTdsPpmFromVoltage(float voltage, float temperatureC) {
  float compensationCoefficient = 1.0 + 0.02 * (temperatureC - 25.0);
  float compensationVoltage = voltage / compensationCoefficient;
  float tdsPpm = (133.42 * compensationVoltage * compensationVoltage * compensationVoltage
                 - 255.86 * compensationVoltage * compensationVoltage
                 + 857.39 * compensationVoltage) * 0.5 * TDS_CALIBRATION_FACTOR;

  return tdsPpm < 0 ? 0 : tdsPpm;
}

void printLiveTdsDebug() {
  int raw = readMedianAnalog(activeTdsPin);
  float voltage = raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;
  float temperatureC = readTemperatureC();
  float tdsPpm = calculateTdsPpmFromVoltage(voltage, temperatureC);

  Serial.print("[LIVE TDS] pin=GPIO");
  Serial.print(activeTdsPin);
  Serial.print(" raw=");
  Serial.print(raw);
  Serial.print(" voltage=");
  Serial.print(voltage, 3);
  Serial.print("V temp=");
  Serial.print(temperatureC, 2);
  Serial.print("C ppm=");
  Serial.println(tdsPpm, 1);

  if (raw < TDS_ZERO_WARNING_THRESHOLD) {
    Serial.println("[LIVE TDS] raw is 0. Connect TDS AOUT to this GPIO, connect common GND, power the TDS board, and keep probe in water.");
  }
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

// TCS34725 gives true RGB reflection values, not laboratory chlorophyll.
// Use the gain/offset constants only after comparing with a known water sample.
float estimateChlorophyllPercent(const RgbReading &rgb) {
  if (rgb.clear == 0) {
    return 0;
  }

  float redPercent = reflectionPercent(rgb.red, rgb.clear);
  float greenPercent = reflectionPercent(rgb.green, rgb.clear);
  float bluePercent = reflectionPercent(rgb.blue, rgb.clear);
  float greenDominance = greenPercent - ((redPercent + bluePercent) / 2.0);
  float chlorophyll = greenDominance * (CHLOROPHYLL_CALIBRATION_GAIN / 100.0)
                    + CHLOROPHYLL_CALIBRATION_OFFSET;

  return clampFloat(chlorophyll, 0.0, 100.0);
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
    Serial.println("Upload stopped: WiFi is not connected");
    return;
  }

  RgbReading rgb = {0, 0, 0, 0};
  if (tcsReady) {
    rgb = readRgbAveraged();
  } else {
    Serial.println("TCS34725 not found. RGB values will be 0.");
  }

  float temperatureC = readTemperatureC();
  float tdsPpm = readTdsPpm(temperatureC);
  float chlorophyllPercent = tcsReady ? estimateChlorophyllPercent(rgb) : 0;

  float redPercent = reflectionPercent(rgb.red, rgb.clear);
  float greenPercent = reflectionPercent(rgb.green, rgb.clear);
  float bluePercent = reflectionPercent(rgb.blue, rgb.clear);

  Serial.println("Accurate AquaSense values:");
  Serial.print("  RGB raw R/G/B/C: ");
  Serial.print(rgb.red);
  Serial.print("/");
  Serial.print(rgb.green);
  Serial.print("/");
  Serial.print(rgb.blue);
  Serial.print("/");
  Serial.println(rgb.clear);
  Serial.print("  Reflection % R/G/B: ");
  Serial.print(redPercent, 1);
  Serial.print("/");
  Serial.print(greenPercent, 1);
  Serial.print("/");
  Serial.println(bluePercent, 1);
  Serial.print("  Temperature C: ");
  Serial.println(temperatureC, 2);
  Serial.print("  TDS ppm: ");
  Serial.println(tdsPpm, 2);
  Serial.print("  Chlorophyll estimate %: ");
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
  Serial.println(response);
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(800);

  Serial.println();
  Serial.println("========================================");
  Serial.println(FIRMWARE_VERSION);
  Serial.println("Upload is running. Watch for [LIVE TDS].");
  Serial.println("========================================");

  Wire.begin(21, 22);
  temperatureSensor.begin();
  gpsSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);

  analogReadResolution(12);
  for (int i = 0; i < TDS_ADC_PIN_COUNT; i++) {
    analogSetPinAttenuation(TDS_ADC_PINS[i], ADC_11db);
    pinMode(TDS_ADC_PINS[i], INPUT);
  }

  Serial.println("AquaSense accure firmware started");
  Serial.println("True-value mode: no artificial RGB or chlorophyll percentage boost.");
  scanI2CBus();

  tcsReady = tcs.begin();
  Serial.println(tcsReady ? "TCS34725 found" : "TCS34725 not found");

  Serial.print("DS18B20 sensors found: ");
  Serial.println(temperatureSensor.getDeviceCount());

  activeTdsPin = TDS_PIN;
#if TDS_PIN_AUTO_DETECT
  activeTdsPin = detectBestTdsPin();
#else
  detectBestTdsPin();
  Serial.print("Configured TDS pin for true readings: GPIO");
  Serial.println(activeTdsPin);
#endif
  connectWiFi();
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (lastTdsDebugMs == 0 || millis() - lastTdsDebugMs >= TDS_DEBUG_INTERVAL_MS) {
    lastTdsDebugMs = millis();
    printLiveTdsDebug();
  }

  if (lastUploadMs == 0 || millis() - lastUploadMs >= UPLOAD_INTERVAL_MS) {
    lastUploadMs = millis();
    uploadReading();
  }
}
