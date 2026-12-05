export interface CaptchaValidationRequest {
  readonly code: string;
  readonly formQuestionUniqueId: string;
  readonly formReserveGuid: string;
  readonly validationKey: string;
  readonly validationType: 1;
}
export interface CaptchaValidationResult {
  readonly validate: boolean;
  readonly validateGuid?: string;
}
export function buildCaptchaValidationRequest(
  code: string,
  questionUniqueId: string,
  formGuid: string,
  captchaId: string,
): CaptchaValidationRequest | undefined {
  if (!code.trim() || !questionUniqueId.trim() || !formGuid.trim() || !captchaId.trim()) return undefined;
  return Object.freeze({
    code: code.trim(),
    formQuestionUniqueId: questionUniqueId,
    formReserveGuid: formGuid,
    validationKey: captchaId,
    validationType: 1,
  });
}
export function parseCaptchaValidationResult(value: unknown): CaptchaValidationResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return Object.freeze({ validate: false });
  const envelope = value as Record<string, unknown>;
  if (envelope['success'] === false) return Object.freeze({ validate: false });
  const result = envelope['result'] && typeof envelope['result'] === 'object'
    ? envelope['result'] as Record<string, unknown>
    : envelope;
  return Object.freeze({
    validate: result['validate'] === true,
    ...(typeof result['validateGuid'] === 'string' ? { validateGuid: result['validateGuid'] } : {}),
  });
}

export interface CaptchaAnswerValue extends Readonly<Record<string, string>> {
  readonly answer: string;
  readonly validationKey: string;
}
export function buildCaptchaAnswer(validationGuid: string, captchaId: string): CaptchaAnswerValue | undefined {
  if (!validationGuid.trim() || !captchaId.trim()) return undefined;
  return Object.freeze({ answer: validationGuid, validationKey: captchaId });
}
