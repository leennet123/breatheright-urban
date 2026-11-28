import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDeterministicFallback } from '../src/shared/advisorFallback.ts';
import { buildAirQualityReport } from '../src/shared/airTransform.ts';
import {
  buildProfileGuidance,
  classifyUsAqi,
  findBestWindow,
  findDominantPollutant,
} from '../src/shared/riskEngine.ts';
import type { HourlyPoint } from '../src/shared/airTypes.ts';

test('classifyUsAqi maps EPA tiers accurately', () => {
  assert.deepEqual(classifyUsAqi(25), { category: 'Good', tier: 1 });
  assert.deepEqual(classifyUsAqi(50), { category: 'Good', tier: 1 });
  assert.deepEqual(classifyUsAqi(78), { category: 'Moderate', tier: 2 });
  assert.deepEqual(classifyUsAqi(125), { category: 'Unhealthy for Sensitive Groups', tier: 3 });
  assert.deepEqual(classifyUsAqi(180), { category: 'Unhealthy', tier: 4 });
  assert.deepEqual(classifyUsAqi(250), { category: 'Very Unhealthy', tier: 5 });
  assert.deepEqual(classifyUsAqi(350), { category: 'Hazardous', tier: 6 });
});

test('findDominantPollutant selects highest sub-index', () => {
  const dominant = findDominantPollutant({
    pm2_5: 42,
    pm10: 28,
    nitrogen_dioxide: 65,
    ozone: 51,
  });
  assert.equal(dominant, 'NO2 (Traffic Exhaust)');
});

test('findBestWindow identifies lowest 3-hour rolling average and peak hour', () => {
  const hourly: HourlyPoint[] = [
    { time: '2026-11-28T08:00', us_aqi: 95, category: 'Moderate', pm2_5: 32, pm10: 40, nitrogen_dioxide: 20, ozone: 30 },
    { time: '2026-11-28T09:00', us_aqi: 80, category: 'Moderate', pm2_5: 25, pm10: 35, nitrogen_dioxide: 18, ozone: 32 },
    { time: '2026-11-28T10:00', us_aqi: 40, category: 'Good', pm2_5: 10, pm10: 18, nitrogen_dioxide: 12, ozone: 35 },
    { time: '2026-11-28T11:00', us_aqi: 35, category: 'Good', pm2_5: 8, pm10: 15, nitrogen_dioxide: 10, ozone: 38 },
    { time: '2026-11-28T12:00', us_aqi: 45, category: 'Good', pm2_5: 11, pm10: 20, nitrogen_dioxide: 11, ozone: 42 },
    { time: '2026-11-28T13:00', us_aqi: 140, category: 'Unhealthy for Sensitive Groups', pm2_5: 50, pm10: 65, nitrogen_dioxide: 25, ozone: 70 },
  ];

  const { bestWindow, peakHour } = findBestWindow(hourly, 3);
  assert.ok(bestWindow);
  assert.equal(bestWindow.start_time, '2026-11-28T10:00');
  assert.equal(bestWindow.end_time, '2026-11-28T12:00');
  assert.equal(bestWindow.avg_aqi, 40);
  assert.equal(bestWindow.max_aqi, 45);
  assert.ok(peakHour);
  assert.equal(peakHour.time, '2026-11-28T13:00');
  assert.equal(peakHour.us_aqi, 140);
});

test('buildProfileGuidance adapts risk level for asthma profile at moderate AQI', () => {
  const asthma = buildProfileGuidance(85, 'PM2.5 (Fine Particulates)', 'asthma_respiratory');
  const general = buildProfileGuidance(85, 'PM2.5 (Fine Particulates)', 'general');
  assert.equal(asthma.risk_level, 'Elevated Caution');
  assert.equal(general.risk_level, 'Low-Moderate');
});

test('buildAirQualityReport and deterministic fallback produce grounded metrics', () => {
  const report = buildAirQualityReport({
    raw: {
      latitude: 12.97,
      longitude: 77.59,
      timezone: 'Asia/Kolkata',
      current: {
        time: '2026-11-28T10:00',
        us_aqi: 68,
        pm2_5: 20.4,
        pm10: 36.1,
        nitrogen_dioxide: 14.2,
        ozone: 41.0,
        us_aqi_pm2_5: 68,
        us_aqi_pm10: 34,
        us_aqi_nitrogen_dioxide: 12,
        us_aqi_ozone: 38,
      },
      hourly: {
        time: ['2026-11-28T10:00', '2026-11-28T11:00', '2026-11-28T12:00', '2026-11-28T18:00'],
        us_aqi: [68, 60, 55, 110],
        pm2_5: [20.4, 16.5, 14.2, 39.0],
        pm10: [36.1, 30.0, 26.0, 52.0],
        nitrogen_dioxide: [14.2, 12.0, 11.0, 22.0],
        ozone: [41.0, 44.0, 48.0, 35.0],
      },
    },
    locationName: 'Bengaluru, India',
    fallbackLat: 12.97,
    fallbackLon: 77.59,
    profile: 'outdoor_athlete',
    station: null,
    fromCache: false,
  });

  assert.equal(report.us_aqi, 68);
  assert.equal(report.category, 'Moderate');
  assert.equal(report.hourly_24h.length, 4);

  const advice = buildDeterministicFallback(report, 'Is 6:00 PM safe for a run?', null);
  assert.match(advice.answer, /18:00 local time, the forecast is 110 US AQI/);
  assert.ok(advice.cited_metrics.some((m) => m.includes('18:00 forecast')));
});
