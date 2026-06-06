# AquaSense

Prototype project for estimating chlorophyll in fish farming water using an ESP32 sensor unit and a Supabase + Netlify web application.

- ESP32 firmware: `esp32-firmware/AquaSense_ESP32`
- Web app: `webapp`
- Supabase schema: `supabase/schema.sql`
- Assembly and testing guide: `docs/USER_GUIDE.md`

The web app can be opened locally in demo mode by opening `webapp/index.html`. For live data, configure Supabase, deploy `webapp` to Netlify, and update `webapp/config.js`.

## Quick Demo Flow

1. Open `webapp/index.html` to test the interface in demo mode.
2. Run `supabase/schema.sql` in a Supabase project.
3. Deploy the `webapp` folder to Netlify.
4. Add the Netlify environment variables from `webapp/netlify-env.example`.
5. Update `webapp/config.js` with Supabase URL and anon key.
6. Upload the ESP32 firmware after copying `config.h.example` to `config.h`.

To test the deployed endpoint before the hardware is ready, run:

```bash
AQUASENSE_ENDPOINT=https://hilarious-sorbet-24e755.netlify.app/.netlify/functions/ingest-device \
DEVICE_SHARED_SECRET=AquaSense2026Secret \
AQUASENSE_USER_UNIQUE_ID=JEEVAN11 \
node tools/send-sample-reading.mjs
```
