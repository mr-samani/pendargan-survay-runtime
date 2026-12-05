import { describe, expect, it } from 'vitest';
import { buildCaptchaAnswer, buildCaptchaValidationRequest, parseCaptchaValidationResult } from './captcha-validation';

describe('Captcha validation adapter', () => {
  it('builds the archived server request with the captcha challenge ID', () => {
    expect(buildCaptchaValidationRequest('  12345 ', 'question-fid', 'form-guid', 'captcha-id')).toEqual({
      code: '12345', formQuestionUniqueId: 'question-fid', formReserveGuid: 'form-guid',
      validationKey: 'captcha-id', validationType: 1,
    });
  });
  it('preserves the validation GUID and challenge key in the serialized answer object', () => {
    expect(buildCaptchaAnswer('validation-guid', 'challenge-id')).toEqual({
      answer: 'validation-guid', validationKey: 'challenge-id',
    });
    expect(buildCaptchaAnswer('', 'challenge-id')).toBeUndefined();
  });
  it('rejects incomplete requests and safely unwraps the server result', () => {
    expect(buildCaptchaValidationRequest('', 'q', 'f', 'c')).toBeUndefined();
    expect(parseCaptchaValidationResult({ success: true, result: { validate: true, validateGuid: 'answer-guid' } }))
      .toEqual({ validate: true, validateGuid: 'answer-guid' });
    expect(parseCaptchaValidationResult({ success: false, result: { validate: true } })).toEqual({ validate: false });
    expect(parseCaptchaValidationResult(null)).toEqual({ validate: false });
  });
});
