# AquaSense Prototype User Guide

## 1. Project Goal

AquaSense is a student engineering prototype for fish farming ponds or tanks. It uses an ESP32, RGB reflection sensing, temperature sensing, TDS sensing, and GPS location to estimate chlorophyll level in an aquatic body and send the data to a web application.

The chlorophyll percentage in this prototype is an estimated index from RGB reflection:

```text
chlorophyll % = normalized green reflection - average(normalized red, normalized blue)
```

For scientific use, calibrate this formula with known chlorophyll-a samples from a lab or a trusted water testing kit.

## 2. Folder Structure

```text
esp32-firmware/
  AquaSense_ESP32/
    AquaSense_ESP32.ino
    config.h.example

webapp/
  index.html
  styles.css
  app.js
  config.js
  config.example.js
  netlify-env.example
  netlify/
    functions/
      ingest-device.js
      device-status.js

supabase/
  schema.sql

docs/
  USER_GUIDE.md
  wiring-diagram.svg

tools/
  send-sample-reading.mjs
```

The ESP32 code and website code are intentionally separate.

## 3. Required Components

- ESP32 development board
- TCS34725 RGB color sensor
- DS18B20 waterproof temperature sensor
- 4.7 kOhm resistor for DS18B20 data pull-up
- Analog TDS sensor module and probe
- NEO-8M GPS module
- Breadboard and jumper wires
- USB cable for programming ESP32
- Waterproof container or floating mount for field testing

## 4. Wiring Connections

Open `docs/wiring-diagram.svg` for a simple visual connection diagram.

| Module | Module Pin | ESP32 Pin | Notes |
|---|---:|---:|---|
| TCS34725 | VIN | 3.3V | Use 3.3V logic |
| TCS34725 | GND | GND | Common ground |
| TCS34725 | SDA | GPIO 21 | I2C data |
| TCS34725 | SCL | GPIO 22 | I2C clock |
| DS18B20 | VDD | 3.3V | Waterproof red wire usually VDD |
| DS18B20 | GND | GND | Waterproof black wire usually GND |
| DS18B20 | DATA | GPIO 5 | Add 4.7 kOhm resistor from DATA to 3.3V |
| TDS module | VCC | 3.3V or 5V | Follow your module rating |
| TDS module | GND | GND | Common ground |
| TDS module | AOUT | GPIO 34 | Analog input only |
| NEO-8M GPS | VCC | 3.3V or 5V | Follow your GPS module rating |
| NEO-8M GPS | GND | GND | Common ground |
| NEO-8M GPS | TX | GPIO 16 | ESP32 RX2 |
| NEO-8M GPS | RX | GPIO 17 | ESP32 TX2 |

Important: keep every module ground connected together. Do not submerge bare electronics. Only the waterproof DS18B20 probe and TDS probe should touch water.

## 5. Physical Assembly

1. Fix the ESP32 and modules on a dry board or inside a waterproof box.
2. Place the TCS34725 so it can view the water sample or reflected light from the water surface.
3. Use a stable white LED or daylight source for consistent RGB readings.
4. Place the DS18B20 probe in the water.
5. Place the TDS probe in the water, away from metal objects and bubbles.
6. Keep the GPS module facing upward. Test it near a window or outdoors for the first satellite fix.
7. Use strain relief for cables so movement does not pull wires out.

## 6. ESP32 Software Setup

1. Install Arduino IDE.
2. Add ESP32 board support in Arduino IDE Board Manager.
3. Install these Arduino libraries:
   - `Adafruit TCS34725`
   - `Adafruit BusIO`
   - `OneWire`
   - `DallasTemperature`
   - `TinyGPSPlus`
4. Open `esp32-firmware/AquaSense_ESP32/AquaSense_ESP32.ino`.
5. Copy `config.h.example` to `config.h`.
6. Edit `config.h`:

```cpp
#define WIFI_SSID "YOUR_WIFI_NAME"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define AQUASENSE_ENDPOINT "https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device"
#define DEVICE_SHARED_SECRET "AquaSense2026Secret"
#define AQUASENSE_USER_UNIQUE_ID "JEEVAN11"
#define AQUASENSE_DEVICE_ID "AQS-ESP32-001"
```

7. Select your ESP32 board and port.
8. Upload the sketch.
9. Open Serial Monitor at `115200` baud.

## 7. Supabase Setup

1. Create a Supabase project.
2. Open SQL Editor.
3. Run `supabase/schema.sql`.
4. Go to Project Settings, API.
5. Copy:
   - Project URL
   - Anon public key
   - Service role key

Keep the service role key private. Only use it in Netlify environment variables, never in frontend code.

## 8. Netlify Deployment

Netlify is used to host the AquaSense website and run the server endpoints that receive data from the ESP32.

### 8.1 Prepare Supabase Values

Before opening Netlify, keep these Supabase values ready:

| Supabase value | Where to find it |
|---|---|
| Project URL | Supabase project -> Project Settings -> API |
| Anon public key | Supabase project -> Project Settings -> API |
| Service role key | Supabase project -> Project Settings -> API |

Important: the `anon public key` can be used in the website. The `service role key` must stay private and should only be added inside Netlify environment variables.

### 8.2 Edit Website Config

Open this file:

```text
webapp/config.js
```

Change it like this:

```js
window.AQUASENSE_CONFIG = {
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY",
  DEVICE_STATUS_ENDPOINT: "/.netlify/functions/device-status"
};
```

Example:

```js
window.AQUASENSE_CONFIG = {
  SUPABASE_URL: "https://abcdxyzcompany.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIs...",
  DEVICE_STATUS_ENDPOINT: "/.netlify/functions/device-status"
};
```

Do not put the service role key in `config.js`.

Very important: `SUPABASE_URL` must not include `/rest/v1`.

Correct:

```text
https://fxmrvkkwxqefbykgycjr.supabase.co
```

Wrong:

```text
https://fxmrvkkwxqefbykgycjr.supabase.co/rest/v1/
```

If you use the wrong one, signup may show:

```text
Invalid path specified in request URL
```

### 8.3 Create Netlify Site

1. Go to Netlify.
2. Login or create an account.
3. Click `Add new site`.
4. Choose `Deploy manually` if you are uploading files directly.
5. Drag and drop the full `webapp` folder into Netlify.

If Netlify asks for build settings, use:

| Setting | Value |
|---|---|
| Build command | Leave empty |
| Publish directory | `.` |
| Functions directory | `netlify/functions` |

This project does not need `npm install` or a build command.

### 8.4 Add Netlify Environment Variables

After the site is created:

1. Open the Netlify site dashboard.
2. Go to `Site configuration`.
3. Open `Environment variables`.
4. Click `Add a variable`.
5. Add these three variables:

| Variable name | Value to paste |
|---|---|
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase service role key |
| `DEVICE_SHARED_SECRET` | A secret text you choose, for example `AquaSense2026Secret` |

The same `DEVICE_SHARED_SECRET` must also be used in ESP32 `config.h`.

Example:

```cpp
#define DEVICE_SHARED_SECRET "AquaSense2026Secret"
```

### 8.5 Redeploy Website

After adding environment variables:

1. Go to Netlify `Deploys`.
2. Click `Trigger deploy`.
3. Choose `Deploy site`.
4. Wait until Netlify shows `Published`.

### 8.6 Copy Your Netlify Website URL

After deployment, Netlify gives a website URL like:

```text
https://aquasense-demo.netlify.app
```

Your ESP32 endpoint becomes:

```text
https://aquasense-demo.netlify.app/.netlify/functions/ingest-device
```

Put this full endpoint in ESP32 `config.h`:

```cpp
#define AQUASENSE_ENDPOINT "https://aquasense-demo.netlify.app/.netlify/functions/ingest-device"
```

### 8.7 Check If Netlify Functions Work

Open this URL in a browser, replacing the site name:

```text
https://aquasense-demo.netlify.app/.netlify/functions/device-status?device_id=AQS-ESP32-001
```

If it works, you should see text like:

```json
{"connected":false,"device_id":"AQS-ESP32-001","last_seen_at":null}
```

This means the Netlify function is working. The device will show connected only after the ESP32 sends data.

### 8.8 Common Netlify Mistakes

| Problem | What to check |
|---|---|
| Website opens but login fails | Check `webapp/config.js` has correct Supabase URL and anon key |
| Device data does not appear | Check Netlify environment variables |
| `Supabase server environment is not configured` | Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Netlify environment variables, then redeploy |
| ESP32 Serial Monitor shows `401` | `DEVICE_SHARED_SECRET` is different in ESP32 and Netlify |
| ESP32 Serial Monitor shows `500` | Supabase URL or service role key is wrong in Netlify |
| Device status URL shows page not found | Functions folder should be `netlify/functions` |

## 9. Live Data Flow

```text
ESP32 sensors
  -> WiFi
  -> Netlify function: ingest-device
  -> Supabase devices and sensor_readings tables
  -> AquaSense web dashboard
```

The browser never receives the Supabase service role key. The ESP32 uses a shared device secret, and the Netlify function uses the service role key privately on the server side.

## 10. Web Application Use

1. Open the Netlify website.
2. Sign up with:
   - Name
   - Email
   - Password
   - Unique user ID, for example `JEEVAN11`
3. Put the same unique user ID in ESP32 `config.h`.
4. Login using email, password, and unique user ID.
5. On the home page, enter device ID such as `AQS-ESP32-001`.
6. Click `Check status`.
7. The home page displays:
   - RGB light reflection with normal/not normal guidance
   - Temperature
   - Chlorophyll percentage with fish farming guidance
   - TDS value with freshwater fish guidance
8. Use `Open GPS map` to see the latest sample location.
9. Use `Previous collected data` to view old readings in a feed.
10. Use the menu to download a PDF report.
11. Select a report date range before downloading the PDF.
12. Use `Download mobile app` from the menu to install AquaSense on a phone.
13. Use the Help page for helpline and Gmail.
14. Use Logout when finished.

Farmer guidance used in the dashboard:

| Reading | Normal guide in this prototype |
|---|---|
| RGB reflection | 15-65% reflection is shown as normal pond reflection |
| Chlorophyll | 10-40% is shown as good for fish farming |
| TDS | 200-500 ppm is shown as good for freshwater fish |

These ranges are prototype guidance. Adjust them later for your fish species, pond type, local water, and lab calibration.

## 11. Device Endpoint

The ESP32 sends data to:

```text
https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device
```

The web app checks connection status from:

```text
https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/device-status?device_id=AQS-ESP32-001
```

The device is shown as connected if it uploaded within the last 90 seconds.

## 12. Testing Procedure

### Sensor Test

1. Upload firmware.
2. Open Serial Monitor at `115200`.
3. Confirm `TCS34725 found`.
4. Put the DS18B20 probe in room-temperature water.
5. Put the TDS probe in clean water, then in a known TDS calibration solution.
6. Move the RGB sensor over white, green, and dark surfaces to confirm RGB values change.
7. Take the GPS module outdoors and wait for satellite fix.

### Web Test

1. Open `webapp/index.html` locally to view demo mode.
2. After Supabase setup, create a real account.
3. Deploy to Netlify.
4. Open the deployed site and login.
5. Turn on the ESP32.
6. Wait 30 seconds.
7. Click `Check status`.
8. Confirm the dashboard updates.

### Endpoint Test

Use the simulator script after deployment:

```bash
AQUASENSE_ENDPOINT=https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device \
DEVICE_SHARED_SECRET=AquaSense2026Secret \
AQUASENSE_USER_UNIQUE_ID=JEEVAN11 \
AQUASENSE_DEVICE_ID=AQS-ESP32-001 \
node tools/send-sample-reading.mjs
```

Or use this sample request:

```bash
curl -X POST "https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device" \
  -H "content-type: application/json" \
  -H "x-device-secret: AquaSense2026Secret" \
  -d '{
    "device_id":"AQS-ESP32-001",
    "user_unique_id":"JEEVAN11",
    "rgb_red":120,
    "rgb_green":240,
    "rgb_blue":130,
    "rgb_clear":500,
    "temperature_c":27.5,
    "tds_ppm":410,
    "chlorophyll_percent":32.4,
    "latitude":10.8505,
    "longitude":76.2711,
    "gps_satellites":7
  }'
```

### Presentation Day Test

1. Create the Supabase user first.
2. Confirm the account by email if Supabase email confirmation is enabled.
3. Run the simulator script once.
4. Login to the web app.
5. Confirm one sample appears in Previous collected data.
6. Turn on the ESP32.
7. Confirm the connection status changes to connected after upload.
8. Download the PDF report and open it in a browser.

## 13. Calibration Notes

- Use the same light source and same distance from water for every RGB reading.
- Record RGB values from water samples with known chlorophyll-a concentration.
- Adjust `CALIBRATION_MULTIPLIER` in `AquaSense_ESP32.ino`.
- For TDS, use a standard calibration solution and adjust the formula if your TDS module provides a different conversion.
- Temperature compensation improves TDS accuracy, so keep DS18B20 working.

Suggested simple calibration table:

| Sample | Known chlorophyll level | Red | Green | Blue | Clear | Calculated % | Notes |
|---|---:|---:|---:|---:|---:|---:|---|
| Clean water | Low |  |  |  |  |  | Baseline |
| Mild algae water | Medium |  |  |  |  |  | Test sample |
| Dense algae water | High |  |  |  |  |  | Test sample |

## 14. Common Problems

| Problem | Fix |
|---|---|
| TCS34725 not found | Check SDA/SCL wiring, 3.3V, GND, and library installation |
| Temperature reads 25 °C always | DS18B20 may be disconnected; check 4.7 kOhm pull-up resistor |
| TDS reads 0 | Check analog pin GPIO 34, probe connection, and module power |
| GPS has no location | Move outdoors, wait several minutes, check TX to GPIO 16 |
| Device offline in web app | Check WiFi, Netlify endpoint URL, secret, and Serial Monitor POST status |
| Login works but no data appears | Check that ESP32 unique user ID matches web account unique user ID |
| ESP32 connects to WiFi but not website | Open Serial Monitor at `115200` and check `POST status`. `200` means success, `401` means wrong secret, `500` often means wrong Supabase setup or missing user ID |
| TCS34725 not connected | Firmware still uploads zero RGB values so the device can show connected, but fix SDA/SCL wiring for real readings |

## 15. RGB Sensor Not Connected Fix

If Serial Monitor shows:

```text
TCS34725 not found
Warning: TCS34725 not found. Uploading zero RGB values
```

then WiFi and website upload are working, but the ESP32 cannot detect the RGB color sensor.

Check TCS34725 wiring:

| TCS34725 Pin | ESP32 Pin |
|---|---:|
| VIN | 3.3V |
| GND | GND |
| SDA | GPIO 21 |
| SCL | GPIO 22 |

Important checks:

- Make sure SDA is connected to GPIO 21, not GPIO 22.
- Make sure SCL is connected to GPIO 22, not GPIO 21.
- Make sure sensor GND and ESP32 GND are connected together.
- Try 3.3V first. If your TCS34725 breakout board says VIN supports 5V, 5V can also be used.
- Use short jumper wires for SDA and SCL.
- Check that the Arduino library `Adafruit TCS34725` is installed.

After uploading the firmware, Serial Monitor now scans I2C. A working TCS34725 should show:

```text
I2C device found at 0x29
TCS34725 found
```

If it says:

```text
No I2C devices found
```

then the RGB sensor wiring or power is wrong.

## 16. Temperature Shows 25 and TDS Shows 0

If Serial Monitor payload shows:

```text
"temperature_c":25
"tds_ppm":0
```

then these are not real water readings yet.

### DS18B20 Temperature Fix

The firmware uses `25.00 C` as a fallback when the DS18B20 is not detected.

Check DS18B20 wiring:

| DS18B20 Wire/Pin | ESP32 Pin |
|---|---:|
| VDD / Red | 3.3V |
| GND / Black | GND |
| DATA / Yellow | GPIO 5 |
| 4.7k resistor | DATA to 3.3V |

Serial Monitor should show:

```text
DS18B20 sensors found: 1
```

If it shows:

```text
DS18B20 sensors found: 0
```

then check the DATA wire and the 4.7k pull-up resistor.

### TDS Sensor Fix

Check TDS wiring:

| TDS Module Pin | ESP32 Pin |
|---|---:|
| VCC | 3.3V recommended |
| GND | GND |
| AOUT / Analog Out | GPIO 34 |

Important:

- Use `AOUT` or `Analog Out`, not `DOUT`.
- Keep TDS GND connected to ESP32 GND.
- Put the TDS probe in water.
- GPIO 34 is input-only, which is correct for analog reading.
- Do not send more than 3.3V into GPIO 34.

The updated firmware prints:

```text
TDS raw ADC: ...
TDS voltage: ... V
```

If `TDS raw ADC` is near `0`, the ESP32 is not receiving analog voltage from the TDS module. Check VCC, GND, AOUT, and probe connection.
