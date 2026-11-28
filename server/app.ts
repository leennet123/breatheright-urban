import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { SensitivityProfile } from '../src/shared/airTypes.ts';
import {
  AirQualityQuerySchema,
  AssistantBodySchema,
  GeocodeQuerySchema,
} from '../src/shared/validation.ts';
import { generateGroundedAdvice } from './advisorService.ts';
import { getAirQualityReport, searchCities } from './airService.ts';

export interface CreateAppOptions {
  serveStatic?: boolean;
  distDir?: string;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAqKey = process.env.OPENAQ_API_KEY?.trim();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      ai_configured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
      openaq_configured: Boolean(openAqKey),
    });
  });

  app.get('/api/geocode', async (req, res) => {
    const parsed = GeocodeQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid city search query (min 2 characters).' });
      return;
    }
    try {
      const matches = await searchCities(parsed.data.q);
      res.json(matches);
    } catch {
      res.status(502).json({ error: 'Geocoding service is temporarily unavailable.' });
    }
  });

  app.get('/api/air-quality', async (req, res) => {
    const parsed = AirQualityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coordinates or sensitivity profile.' });
      return;
    }
    const { lat, lon, name, profile, refresh } = parsed.data;
    const bypassCache = refresh === '1' || refresh === 'true';

    try {
      const report = await getAirQualityReport(
        lat,
        lon,
        name,
        profile as SensitivityProfile,
        bypassCache,
      );
      res.json(report);
    } catch {
      res.status(502).json({ error: 'Air quality data feed is temporarily unavailable.' });
    }
  });

  app.get('/api/commute-window', async (req, res) => {
    const parsed = AirQualityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coordinates or sensitivity profile.' });
      return;
    }
    const { lat, lon, name, profile } = parsed.data;

    try {
      const report = await getAirQualityReport(lat, lon, name, profile as SensitivityProfile);
      res.json({
        location_name: report.location_name,
        observed_at: report.observed_at,
        best_window_24h: report.best_window_24h,
        peak_hour_24h: report.peak_hour_24h,
        guidance: report.guidance,
      });
    } catch {
      res.status(502).json({ error: 'Air quality data feed is temporarily unavailable.' });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const parsed = AssistantBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'Please provide a valid question (3–500 characters) and location.' });
      return;
    }

    const { latitude, longitude, location_name, profile, question } = parsed.data;
    try {
      const report = await getAirQualityReport(
        latitude,
        longitude,
        location_name,
        profile as SensitivityProfile,
      );
      const advice = await generateGroundedAdvice(report, question);
      res.json(advice);
    } catch {
      res.status(502).json({ error: 'Unable to load live air metrics for the assistant.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (options.serveStatic) {
    const distPath = options.distDir ?? path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}
