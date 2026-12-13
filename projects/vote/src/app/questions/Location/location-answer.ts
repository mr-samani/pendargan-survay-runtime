export interface SurveyLocationCoordinates {
  readonly latitude: number;
  readonly longitude: number;
  readonly zoom: number;
}

/** Legacy Location answers are serialized as latitude,longitude,zoom. */
export function parseSurveyLocationAnswer(value: unknown): SurveyLocationCoordinates | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parts = value.split(/،|,/).map(item => item.trim());
  if (parts.length < 2 || parts.length > 3 || !parts[0] || !parts[1]) return null;
  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);
  const zoom = parts[2] ? Number(parts[2]) : 18;
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      !Number.isFinite(zoom) || zoom < 0 || zoom > 24) return null;
  return Object.freeze({ latitude, longitude, zoom });
}

export function serializeSurveyLocationAnswer(value: SurveyLocationCoordinates): string | null {
  if (!Number.isFinite(value.latitude) || value.latitude < -90 || value.latitude > 90 ||
      !Number.isFinite(value.longitude) || value.longitude < -180 || value.longitude > 180 ||
      !Number.isFinite(value.zoom) || value.zoom < 0 || value.zoom > 24) return null;
  return [value.latitude, value.longitude, value.zoom].join(',');
}
