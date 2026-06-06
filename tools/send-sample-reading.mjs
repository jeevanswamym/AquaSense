#!/usr/bin/env node

const endpoint = process.env.AQUASENSE_ENDPOINT;
const secret = process.env.DEVICE_SHARED_SECRET;
const userUniqueId = process.env.AQUASENSE_USER_UNIQUE_ID || "JEEVAN11";
const deviceId = process.env.AQUASENSE_DEVICE_ID || "AQS-ESP32-001";

if (!endpoint || !secret) {
  console.error("Missing required environment variables.");
  console.error("Set AQUASENSE_ENDPOINT and DEVICE_SHARED_SECRET before running this script.");
  console.error("");
  console.error("Example:");
  console.error("AQUASENSE_ENDPOINT=https://your-site.netlify.app/.netlify/functions/ingest-device \\");
  console.error("DEVICE_SHARED_SECRET=your-secret \\");
  console.error("AQUASENSE_USER_UNIQUE_ID=JEEVAN11 \\");
  console.error("node tools/send-sample-reading.mjs");
  process.exit(1);
}

const red = randomInt(105, 185);
const green = randomInt(175, 285);
const blue = randomInt(95, 165);
const clear = red + green + blue + randomInt(40, 120);
const temperature = randomFloat(25.8, 30.2);
const tds = randomFloat(320, 620);
const chlorophyll = estimateChlorophyllPercent(red, green, blue, clear);

const payload = {
  device_id: deviceId,
  user_unique_id: userUniqueId,
  rgb_red: red,
  rgb_green: green,
  rgb_blue: blue,
  rgb_clear: clear,
  temperature_c: Number(temperature.toFixed(2)),
  tds_ppm: Number(tds.toFixed(2)),
  chlorophyll_percent: Number(chlorophyll.toFixed(2)),
  latitude: 10.8505 + randomFloat(-0.003, 0.003),
  longitude: 76.2711 + randomFloat(-0.003, 0.003),
  gps_satellites: randomInt(5, 11)
};

const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-device-secret": secret
  },
  body: JSON.stringify(payload)
});

const text = await response.text();
console.log(`Status: ${response.status}`);
console.log(text);

if (!response.ok) {
  process.exit(1);
}

function estimateChlorophyllPercent(redValue, greenValue, blueValue, clearValue) {
  if (!clearValue) {
    return 0;
  }

  const normalizedRed = redValue / clearValue;
  const normalizedGreen = greenValue / clearValue;
  const normalizedBlue = blueValue / clearValue;
  const index = normalizedGreen - ((normalizedRed + normalizedBlue) / 2);
  return clamp(index * 100, 0, 100);
}

function randomInt(min, max) {
  return Math.floor(randomFloat(min, max + 1));
}

function randomFloat(min, max) {
  return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
