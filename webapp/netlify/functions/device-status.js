const jsonHeaders = {
  "content-type": "application/json",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-allow-methods": "GET,OPTIONS"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: jsonHeaders, body: "" };
  }

  if (event.httpMethod !== "GET") {
    return response(405, { error: "Use GET" });
  }

  const deviceId = event.queryStringParameters?.device_id;
  if (!deviceId) {
    return response(400, { error: "device_id query parameter is required" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return response(500, { error: "Supabase server environment is not configured" });
  }

  const path = `/rest/v1/devices?device_id=eq.${encodeURIComponent(deviceId)}&select=device_id,user_unique_id,last_seen_at,name&limit=1`;

  try {
    const devices = await supabaseFetch(supabaseUrl, serviceRoleKey, path);
    const device = devices[0];

    if (!device || !device.last_seen_at) {
      return response(200, { connected: false, device_id: deviceId, last_seen_at: null });
    }

    const lastSeenMs = new Date(device.last_seen_at).getTime();
    const ageSeconds = Math.round((Date.now() - lastSeenMs) / 1000);
    const connected = ageSeconds <= 90;

    return response(200, {
      connected,
      device_id: device.device_id,
      name: device.name,
      user_unique_id: device.user_unique_id,
      last_seen_at: device.last_seen_at,
      age_seconds: ageSeconds
    });
  } catch (error) {
    return response(500, { error: error.message });
  }
};

async function supabaseFetch(supabaseUrl, key, path) {
  const result = await fetch(`${supabaseUrl}${path}`, {
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`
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
