const jsonHeaders = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type,x-device-secret",
  "access-control-allow-methods": "POST,OPTIONS"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: jsonHeaders, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return response(405, { error: "Use POST" });
  }

  const expectedSecret = process.env.DEVICE_SHARED_SECRET;
  const suppliedSecret = event.headers["x-device-secret"] || event.headers["X-Device-Secret"];

  if (!expectedSecret || suppliedSecret !== expectedSecret) {
    return response(401, { error: "Device secret is missing or invalid" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return response(500, { error: "Supabase server environment is not configured" });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return response(400, { error: "Invalid JSON body" });
  }

  const required = [
    "device_id",
    "user_unique_id",
    "rgb_red",
    "rgb_green",
    "rgb_blue",
    "temperature_c",
    "tds_ppm",
    "chlorophyll_percent"
  ];

  const missing = required.filter((field) => body[field] === undefined || body[field] === null || body[field] === "");
  if (missing.length) {
    return response(400, { error: `Missing fields: ${missing.join(", ")}` });
  }

  const devicePayload = {
    device_id: String(body.device_id),
    user_unique_id: String(body.user_unique_id),
    name: body.device_name || "AquaSense Prototype",
    last_seen_at: new Date().toISOString()
  };

  const readingPayload = {
    device_id: String(body.device_id),
    user_unique_id: String(body.user_unique_id),
    rgb_red: Number(body.rgb_red),
    rgb_green: Number(body.rgb_green),
    rgb_blue: Number(body.rgb_blue),
    rgb_clear: nullableNumber(body.rgb_clear),
    temperature_c: Number(body.temperature_c),
    tds_ppm: Number(body.tds_ppm),
    chlorophyll_percent: Number(body.chlorophyll_percent),
    latitude: nullableNumber(body.latitude),
    longitude: nullableNumber(body.longitude),
    gps_satellites: nullableNumber(body.gps_satellites)
  };

  try {
    await supabaseFetch(supabaseUrl, serviceRoleKey, "/rest/v1/devices?on_conflict=device_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(devicePayload)
    });

    const inserted = await supabaseFetch(supabaseUrl, serviceRoleKey, "/rest/v1/sensor_readings", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(readingPayload)
    });

    return response(200, { ok: true, reading: inserted[0] || null });
  } catch (error) {
    return response(500, { error: error.message });
  }
};

function nullableNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function supabaseFetch(supabaseUrl, key, path, options = {}) {
  const result = await fetch(`${supabaseUrl}${path}`, {
    ...options,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...(options.headers || {})
    }
  });

  const text = await result.text();
  const data = text ? JSON.parse(text) : null;

  if (!result.ok) {
    throw new Error(data?.message || data?.error || `Supabase request failed with ${result.status}`);
  }

  return data;
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: jsonHeaders,
    body: JSON.stringify(body)
  };
}
