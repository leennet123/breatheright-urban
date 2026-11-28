import type { AirQualityReport, AssistantResponse } from './airTypes.ts';

export const ADVISOR_DISCLAIMER =
  'Informational air-quality guidance based on modeled forecasts; not medical advice. Consult a clinician for respiratory symptoms.';

export function buildDeterministicFallback(
  report: AirQualityReport,
  question: string,
  notice: string | null,
): AssistantResponse {
  const q = question.toLowerCase();
  const timeMatch = q.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  let matchedHourNote = '';
  const cited: string[] = [
    `US AQI: ${report.us_aqi} (${report.category})`,
    `Dominant: ${report.dominant_pollutant}`,
  ];

  if (report.pollutants.pm2_5 !== null) {
    cited.push(`PM2.5: ${report.pollutants.pm2_5.toFixed(1)} µg/m³`);
  }

  if (timeMatch) {
    let hr = Number.parseInt(timeMatch[1], 10);
    const meridiem = timeMatch[3];
    if (meridiem === 'pm' && hr < 12) hr += 12;
    if (meridiem === 'am' && hr === 12) hr = 0;
    if (hr >= 0 && hr <= 23) {
      const hh = String(hr).padStart(2, '0');
      const matched = report.hourly_24h.find((h) => h.time.slice(11, 13) === hh);
      if (matched) {
        cited.push(
          `${matched.time.slice(11, 16)} forecast: ${matched.us_aqi} US AQI (${matched.category})`,
        );
        matchedHourNote = ` At ${matched.time.slice(11, 16)} local time, the forecast is ${matched.us_aqi} US AQI (${matched.category}).`;
      }
    }
  }

  let topicNote = '';
  if (q.includes('window') || q.includes('ventilat') || q.includes('fresh air')) {
    if (report.best_window_24h) {
      topicNote = ` For natural ventilation, open windows during the cleanest 3-hour block (${report.best_window_24h.start_time.slice(11, 16)}–${report.best_window_24h.end_time.slice(11, 16)}, avg ${report.best_window_24h.avg_aqi} AQI).`;
    }
  } else if (q.includes('mask') || q.includes('n95') || q.includes('commute')) {
    const maskAdvice =
      report.severity_tier >= 3
        ? ' A well-fitting N95/KN95 respirator is recommended for outdoor commuting.'
        : ' A respirator is generally optional for most people right now unless sensitive to traffic exhaust.';
    topicNote = maskAdvice;
  } else if (q.includes('peak') || q.includes('worst') || q.includes('avoid')) {
    if (report.peak_hour_24h) {
      topicNote = ` Peak exposure is projected around ${report.peak_hour_24h.time.slice(11, 16)} at ${report.peak_hour_24h.us_aqi} US AQI (${report.peak_hour_24h.category}).`;
    }
  }

  if (report.best_window_24h) {
    cited.push(
      `Best 3h window: ${report.best_window_24h.start_time.slice(11, 16)}–${report.best_window_24h.end_time.slice(11, 16)} (avg ${report.best_window_24h.avg_aqi} AQI)`,
    );
  }
  if (report.peak_hour_24h && cited.length < 5) {
    cited.push(
      `Peak hour: ${report.peak_hour_24h.time.slice(11, 16)} (${report.peak_hour_24h.us_aqi} AQI)`,
    );
  }

  const profileLabel = report.guidance.profile.replace(/_/g, ' ');
  const windowSummary =
    !topicNote && report.best_window_24h ? ` ${report.best_window_24h.summary}` : '';

  const answer = `For ${report.location_name} (${profileLabel} profile), current air quality is ${report.us_aqi} US AQI (${report.category}), driven by ${report.dominant_pollutant}.${matchedHourNote} ${report.guidance.headline}${topicNote}${windowSummary}`;

  return {
    answer,
    recommended_actions: report.guidance.actions,
    cited_metrics: cited.slice(0, 5),
    mode: 'Deterministic Rule Engine',
    notice,
    disclaimer: ADVISOR_DISCLAIMER,
  };
}
