// AquaSense ESP32 configuration
// Fill in WIFI_SSID and WIFI_PASSWORD before uploading to ESP32.

#pragma once

#define WIFI_SSID "sanjana"
#define WIFI_PASSWORD "dec-2219"

#define AQUASENSE_ENDPOINT "https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device"
#define DEVICE_SHARED_SECRET "AquaSense2026Secret"

// This must match the unique user ID used during AquaSense signup/login.
#define AQUASENSE_USER_UNIQUE_ID "JEEVAN11"

// This device ID is shown in the web app device connection page.
#define AQUASENSE_DEVICE_ID "AQS-ESP32-001"

// Main prototype sensor pins.
#define TDS_PIN 34
#define ONE_WIRE_BUS 5

// Keep 1.0 unless you calibrate with a known TDS solution.
#define TDS_CALIBRATION_FACTOR 1.0

#define UPLOAD_INTERVAL_MS 3000
