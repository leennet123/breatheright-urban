import { z } from 'zod';

export const ProfileSchema = z.enum([
  'general',
  'outdoor_athlete',
  'asthma_respiratory',
  'child_older_adult',
]);

export const GeocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
});

export const AirQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).default('Selected Location'),
  profile: ProfileSchema.default('general'),
  refresh: z.enum(['0', '1', 'true', 'false']).optional(),
});

export const AssistantBodySchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  location_name: z.string().trim().min(1).max(120).default('Selected Location'),
  profile: ProfileSchema.default('general'),
  question: z.string().trim().min(3).max(500),
});
