/*
  DS18B20 Temperature Sensor Test for ESP32

  Wiring:
  - DS18B20 VDD / Red    -> ESP32 3.3V
  - DS18B20 GND / Black  -> ESP32 GND
  - DS18B20 DATA / Yellow -> ESP32 GPIO 5
  - 4.7k resistor between DATA and 3.3V

  If you use another DATA pin, change ONE_WIRE_BUS below.
*/

#include <OneWire.h>
#include <DallasTemperature.h>

#define ONE_WIRE_BUS 5

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println();
  Serial.println("DS18B20 temperature sensor test");
  Serial.print("DATA pin: GPIO ");
  Serial.println(ONE_WIRE_BUS);

  sensors.begin();

  int deviceCount = sensors.getDeviceCount();
  Serial.print("DS18B20 sensors found: ");
  Serial.println(deviceCount);

  if (deviceCount == 0) {
    Serial.println("No sensor found.");
    Serial.println("Check VDD, GND, DATA pin, and 4.7k resistor from DATA to 3.3V.");
  }
}

void loop() {
  sensors.requestTemperatures();
  float temperatureC = sensors.getTempCByIndex(0);

  if (temperatureC == DEVICE_DISCONNECTED_C) {
    Serial.println("Sensor disconnected or not detected.");
  } else {
    Serial.print("Temperature: ");
    Serial.print(temperatureC, 2);
    Serial.print(" C | ");
    Serial.print((temperatureC * 9.0 / 5.0) + 32.0, 2);
    Serial.println(" F");
  }

  delay(1000);
}
