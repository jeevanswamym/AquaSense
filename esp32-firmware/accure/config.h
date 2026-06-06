// AquaSense ESP32 configuration
// Fill in WIFI_SSID and WIFI_PASSWORD before uploading to ESP32.

#pragma once

#define WIFI_SSID "VITAVI"
#define WIFI_PASSWORD "Vtu@123#"

#define AQUASENSE_ENDPOINT "https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device"
#define DEVICE_SHARED_SECRET "AquaSense2026Secret"

// This must match the unique user ID used during AquaSense signup/login.
#define AQUASENSE_USER_UNIQUE_ID "JEEVAN11"

// This device ID is shown in the web app device connection page.
#define AQUASENSE_DEVICE_ID "AQS-ESP32-001"

// TDS sensor AOUT wire must connect to this ESP32 pin.
// Use ADC1 pins while WiFi is active: 32, 33, 34, 35, 36, or 39.
#define TDS_PIN 34
#define TDS_PIN_AUTO_DETECT 0

// DS18B20 temperature sensor data pin.
#define ONE_WIRE_BUS 5

// Print live TDS raw ADC / voltage / ppm in Serial Monitor.
#define TDS_DEBUG_INTERVAL_MS 2000

#define UPLOAD_INTERVAL_MS 3000
