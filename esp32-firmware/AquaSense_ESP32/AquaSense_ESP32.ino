#include <WiFi.h>
#include <ESPmDNS.h>
#include <WebServer.h>
#include <time.h>
#include "sensors.h"
#include "dashboard_html.h"

const char* SSID = "YOUR_WIFI_NAME";
const char* PASS = "YOUR_WIFI_PASSWORD";

WebServer server(80);
unsigned long lastSample = 0;
const unsigned long SAMPLE_MS = 5000;

// ---- thresholds (freshwater pond; tune to your species) ----
const float T_LO_WARN = 22.0, T_HI_WARN = 31.0;
const float T_LO_CRIT = 18.0, T_HI_CRIT = 34.0;
const float RISK_WARN  = 0.55, RISK_ALARM = 0.75, RISK_CRIT = 0.85;

bool timeSynced = false;

void handleRoot() { server.send_P(200, "text/html", DASHBOARD_HTML); }

void handleData() {
  char buf[320];
  snprintf(buf, sizeof(buf),
    "{\"t\":%.2f,\"tds\":%.0f,\"chl\":%.1f,\"o2cap\":%.2f,\"risk\":%.2f,"
    "\"r\":%.0f,\"g\":%.0f,\"b\":%.0f,\"c\":%.0f,\"hour\":%d,\"ts\":%lu}",
    latest.tempC, latest.tds, latest.chlIndex, latest.o2cap, latest.risk,
    latest.r, latest.g, latest.b, latest.clear,
    timeSynced ? hourNow() : -1, latest.ts);
  server.send(200, "application/json", buf);
}

// Accepts a farmer-logged manual DO reading: /logdo?v=4.2
void handleLogDO() {
  if (!server.hasArg("v")) { server.send(400, "text/plain", "missing v"); return; }
  float v = server.arg("v").toFloat();
  if (v > 0 && v < 25) addManualDO(v, timeSynced ? hourNow() : -1);
  server.send(200, "text/plain", "ok");
}

// Last 20 manual entries as JSON so the farmer sees their log
void handleManual() {
  String out = "[";
  for (int i = 0; i < manualCount; i++) {
    if (i) out += ",";
    out += "{\"v\":" + String(manualLog[i].value, 2) +
           ",\"h\":" + String(manualLog[i].hour) +
           ",\"ts\":" + String(manualLog[i].ts) + "}";
  }
  out += "]";
  server.send(200, "application/json", out);
}

void setup() {
  Serial.begin(115200);
  initSensors();
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_GRN, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.begin(SSID, PASS);
  Serial.print("Connecting to WiFi");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    delay(500); Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\nDashboard: http://%s\n", WiFi.localIP().toString().c_str());
    if (MDNS.begin("aquasense")) Serial.println("Also: http://aquasense.local");

    // NTP for hour-of-day (needed for pre-dawn risk boost). Not fatal if it fails.
    configTime(19800, 0, "pool.ntp.org", "time.google.com"); // IST = +5:30
    struct tm tmv;
    if (getLocalTime(&tmv, 8000)) { timeSynced = true; Serial.println("NTP OK"); }
    else Serial.println("NTP failed - risk computed without time-of-day boost");
  } else {
    Serial.println("\nNo WiFi. Hotspot 'AquaSense' (pass: aquasense123)");
    WiFi.mode(WIFI_AP);
    WiFi.softAP("AquaSense", "aquasense123");
    Serial.print("Open http://"); Serial.println(WiFi.softAPIP());
  }

  server.on("/", handleRoot);
  server.on("/data", handleData);
  server.on("/logdo", handleLogDO);
  server.on("/manual", handleManual);
  server.onNotFound([]() { server.send(404, "text/plain", "Not found"); });
  server.begin();
}

void loop() {
  server.handleClient();

  if (millis() - lastSample >= SAMPLE_MS) {
    lastSample = millis();
    takeReading();

    // --- local alarm ---
    int h = timeSynced ? hourNow() : -1;
    bool preDawn = (h >= 1 && h <= 8);
    bool tempBad = (latest.tempC < T_LO_CRIT) || (latest.tempC > T_HI_CRIT);
    bool riskBad = (latest.risk >= RISK_CRIT) ||
                   (latest.risk >= RISK_ALARM && preDawn) ||
                   (latest.risk >= RISK_WARN  && preDawn && latest.tempC > T_HI_WARN);
    bool alarm = tempBad || riskBad;

    digitalWrite(PIN_BUZZER,  alarm ? HIGH : LOW);
    digitalWrite(PIN_LED_RED, alarm ? HIGH : LOW);
    digitalWrite(PIN_LED_GRN, alarm ? LOW  : HIGH);

    Serial.printf("T=%.2fC  TDS=%.0f  Chl=%.1f  O2cap=%.2fmg/L  NightRisk=%.2f  RGB=%.0f/%.0f/%.0f\n",
      latest.tempC, latest.tds, latest.chlIndex, latest.o2cap, latest.risk,
      latest.r, latest.g, latest.b);
  }
}
