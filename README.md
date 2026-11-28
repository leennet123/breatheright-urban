# BreatheRight Urban

A deterministic US EPA air-quality risk engine, 24-hour safe exposure window finder, and grounded outdoor planning assistant powered by live Open-Meteo air-quality forecasts and optional Gemini AI.

## Features

- **Live Air Quality & Pollutant Snapshot**: Real-time US EPA AQI, dominant pollutant detection, and PM2.5, PM10, NO₂, and O₃ concentrations.
- **Sensitivity Profiles**: Tailored risk classification and actionable guidance for *General Public*, *Outdoor Runner / Cyclist*, *Asthma / Respiratory*, and *Child / Older Adult*.
- **24-Hour Exposure Forecast & Best Window**: Interactive bar chart and hourly table highlighting the lowest-exposure 3-hour window and peak pollution hour.
- **City Search, Coordinates, GPS & Saved Hubs**: Search any city worldwide, enter `lat, lon` directly, detect your current location with GPS, save favorite locations locally, and copy shareable report links.
- **Grounded Air Assistant**: Uses server-side Gemini AI when configured (`GEMINI_API_KEY`) and falls back seamlessly to the shared deterministic rule engine grounded in live metrics.
- **Works Everywhere from Git**: Runs as a full-stack Node/Express app, Vercel serverless app, or pure static website (GitHub Pages / Netlify / Cloudflare Pages) via automatic browser-direct Open-Meteo fallback.

## Local Development

```bash
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY or OPENAQ_API_KEY
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev` — Start Express + Vite development server
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npm test` — Run unit tests (`tests/riskEngine.test.ts`)
- `npm run build` — Build frontend (`dist/`) and server bundle (`server.js`)
- `npm start` — Run production Node server (`node server.js --prod`)

## Push to Git & Host

### Option 1: GitHub Pages (Free Static Hosting, Zero Secrets Required)
This repository includes `.github/workflows/deploy.yml`.
1. Push your repository to GitHub on the `main` branch.
2. Open **Settings → Pages** in your GitHub repository and set **Source** to **GitHub Actions**.
3. Every push to `main` automatically typechecks, runs tests, builds `dist/`, and deploys the live site.

> In static mode, city search, live 24-hour forecasts, geolocation, and the deterministic air assistant run directly in the browser using Open-Meteo. Users can also optionally supply a Gemini API key per browser tab inside the Assistant panel.

### Option 2: Vercel (Serverless `/api/*` + Optional Server-Side `GEMINI_API_KEY`)
This repository includes `vercel.json` and `api/index.ts`.
1. Import the Git repository in Vercel.
2. Optionally add `GEMINI_API_KEY` and `OPENAQ_API_KEY` in **Project Settings → Environment Variables**.
3. Deploy — Vercel serves `dist/` and routes `/api/*` through the serverless Express handler.

### Option 3: Render / Railway (Full-Stack Node Service)
This repository includes `render.yaml`.
1. Connect your Git repository to Render (or Railway).
2. Build command: `npm ci && npm run build`
3. Start command: `npm start`
4. Health check path: `/api/health`
5. Optionally configure `GEMINI_API_KEY` and `OPENAQ_API_KEY`.
