/*
  AquaSense TDS sensor test

  Upload this sketch when TDS shows 0 in the main AquaSense firmware.
  It scans ESP32 ADC1 pins and prints raw voltage values.

  TDS module:
  - VCC  -> 3.3V first. If the module still gives 0V, try 5V/VIN and confirm AOUT is below 3.3V.
  - GND  -> ESP32 GND
  - AOUT -> ESP32 GPIO34 by default
  - Probe must be connected and placed in water.
*/

#define TDS_PIN 32

const float ADC_REFERENCE_VOLTAGE = 3.3;
const float ADC_RESOLUTION = 4095.0;
const int ADC_PINS[] = {32, 33, 34, 35, 36, 39};
const int ADC_PIN_COUNT = sizeof(ADC_PINS) / sizeof(ADC_PINS[0]);

int readAverage(int pin, int samples = 20) {
  long total = 0;
  for (int i = 0; i < samples; i++) {
    total += analogRead(pin);
    delay(10);
  }
  return total / samples;
}

float rawToVoltage(int raw) {
  return raw * ADC_REFERENCE_VOLTAGE / ADC_RESOLUTION;
}

float voltageToTds(float voltage, float temperatureC = 25.0) {
  float compensationCoefficient = 1.0 + 0.02 * (temperatureC - 25.0);
  float compensationVoltage = voltage / compensationCoefficient;
  float tdsValue = (133.42 * compensationVoltage * compensationVoltage * compensationVoltage
                  - 255.86 * compensationVoltage * compensationVoltage
                  + 857.39 * compensationVoltage) * 0.5;
  return tdsValue < 0 ? 0 : tdsValue;
}

void setup() {
  Serial.begin(115200);
  delay(800);

  analogReadResolution(12);
  for (int i = 0; i < ADC_PIN_COUNT; i++) {
    analogSetPinAttenuation(ADC_PINS[i], ADC_11db);
    pinMode(ADC_PINS[i], INPUT);
  }

  Serial.println();
  Serial.println("AquaSense TDS test started");
  Serial.println("Connect TDS AOUT to GPIO34 first. Use ADC1 pins only: 32, 33, 34, 35, 36, 39.");
}

void loop() {
  Serial.println();
  Serial.println("ADC1 pin scan:");

  for (int i = 0; i < ADC_PIN_COUNT; i++) {
    int pin = ADC_PINS[i];
    int raw = readAverage(pin, 10);
    float voltage = rawToVoltage(raw);

    Serial.print("GPIO");
    Serial.print(pin);
    Serial.print(" raw=");
    Serial.print(raw);
    Serial.print(" voltage=");
    Serial.print(voltage, 3);
    Serial.println(" V");
  }

  int tdsRaw = readAverage(TDS_PIN);
  float tdsVoltage = rawToVoltage(tdsRaw);
  float tdsPpm = voltageToTds(tdsVoltage);

  Serial.print("Selected TDS GPIO");
  Serial.print(TDS_PIN);
  Serial.print(" -> raw=");
  Serial.print(tdsRaw);
  Serial.print(" voltage=");
  Serial.print(tdsVoltage, 3);
  Serial.print(" V, estimated TDS=");
  Serial.print(tdsPpm, 1);
  Serial.println(" ppm");

  if (tdsRaw < 5) {
    Serial.println("Result is still 0: check AOUT pin, common GND, VCC, probe cable, and whether probe is in water.");
  }

  delay(3000);
}
