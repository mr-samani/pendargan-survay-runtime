import { describe, expect, it } from 'vitest';
import { parseSurveyLocationAnswer, serializeSurveyLocationAnswer } from './location-answer';

describe('Location answer projection', () => {
  it('round-trips the archived latitude,longitude,zoom format', () => {
    const parsed = parseSurveyLocationAnswer('35.701317,51.378057,18');
    expect(parsed).toEqual({ latitude: 35.701317, longitude: 51.378057, zoom: 18 });
    expect(serializeSurveyLocationAnswer(parsed!)).toBe('35.701317,51.378057,18');
  });

  it('accepts Arabic comma separators and defaults missing zoom to 18', () => {
    expect(parseSurveyLocationAnswer('35.7،51.3')).toEqual({
      latitude: 35.7, longitude: 51.3, zoom: 18,
    });
  });

  it('rejects out-of-range and malformed coordinates', () => {
    expect(parseSurveyLocationAnswer('91,10,18')).toBeNull();
    expect(parseSurveyLocationAnswer('35,181,18')).toBeNull();
    expect(parseSurveyLocationAnswer('x,10')).toBeNull();
    expect(parseSurveyLocationAnswer('35,,18')).toBeNull();
    expect(parseSurveyLocationAnswer(',51.4,18')).toBeNull();
    expect(parseSurveyLocationAnswer('35.7,51.4,18,extra')).toBeNull();
    expect(serializeSurveyLocationAnswer({ latitude: 0, longitude: 0, zoom: 30 })).toBeNull();
  });
});
