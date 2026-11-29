/** Shared handling for ABP's IResponse<T> envelope and direct DTO responses. */
export interface AbpErrorPayload {
  readonly message?: string | null;
  readonly details?: string | null;
  readonly code?: string | number | null;
  readonly validationErrors?: readonly {
    readonly message?: string | null;
    readonly members?: readonly string[] | null;
  }[] | null;
}
export interface AbpResponseEnvelope<T> {
  readonly success: boolean;
  readonly result?: T | null;
  readonly error?: AbpErrorPayload | null;
}
export class AbpBusinessError extends Error {
  readonly code?: string | number | null;
  readonly details?: string | null;
  readonly validationErrors?: AbpErrorPayload['validationErrors'];
  constructor(error?: AbpErrorPayload | null, fallbackMessage = 'The server rejected the request.') {
    super(error?.message || fallbackMessage);
    this.name = 'AbpBusinessError';
    this.code = error?.code;
    this.details = error?.details;
    this.validationErrors = error?.validationErrors;
  }
}
/** Unwraps ABP envelopes without breaking endpoints that return a DTO directly. */
export function unwrapAbpResult<T>(response: unknown): T {
  if (!isRecord(response)) return response as T;
  if (typeof response['success'] === 'boolean') {
    const envelope = response as unknown as AbpResponseEnvelope<T>;
    if (!envelope.success) throw new AbpBusinessError(envelope.error);
    if (!Object.prototype.hasOwnProperty.call(response, 'result') || envelope.result == null) {
      throw new Error('The successful ABP response did not contain a result payload.');
    }
    return envelope.result as T;
  }
  if (Object.prototype.hasOwnProperty.call(response, 'result')) return response['result'] as T;
  return response as T;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
