import type { Observable } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import type {
  CreateOrEditVoterAndDetailsOutputDto,
  CreateVoterWithDetailsDto,
} from '@service-proxies/models';
import type { AbpErrorPayload } from '../../../service-proxies/core/abp-response';
import type { SurveyDefinition } from '../definition/definition.types';
import type { SurveyRuntimeSessionSnapshot } from '../session/runtime-session';
import {
  buildSurveyRuntimeSubmission,
  type RuntimeSubmissionOptions,
  type RuntimeSubmissionResult,
} from './survey-runtime-submission';
import type { SurveySubmissionMetadata } from './submission-payload-builder';

export type RuntimeSubmissionApiResponse = CreateOrEditVoterAndDetailsOutputDto & {
  readonly success?: boolean;
  readonly error?: AbpErrorPayload | null;
};

export class RuntimeSubmissionError extends Error {
  readonly code?: string | number | null;
  readonly details?: string | null;
  readonly validationErrors?: AbpErrorPayload['validationErrors'];
  readonly httpStatus?: number;

  constructor(message: string, options: {
    code?: string | number | null;
    details?: string | null;
    validationErrors?: AbpErrorPayload['validationErrors'];
    httpStatus?: number;
  } = {}) {
    super(message);
    this.name = 'RuntimeSubmissionError';
    this.code = options.code;
    this.details = options.details;
    this.validationErrors = options.validationErrors;
    this.httpStatus = options.httpStatus;
  }
}

export type RuntimeSubmissionOutcome =
  | { readonly status: 'submitted'; readonly response: RuntimeSubmissionApiResponse; readonly build: RuntimeSubmissionResult }
  | { readonly status: 'temporary-saved'; readonly response: RuntimeSubmissionApiResponse; readonly build: RuntimeSubmissionResult }
  | { readonly status: 'rejected'; readonly build?: RuntimeSubmissionResult; readonly reason: string }
  | { readonly status: 'failed'; readonly build: RuntimeSubmissionResult; readonly error: RuntimeSubmissionError; readonly response?: RuntimeSubmissionApiResponse };

export interface RuntimeSubmissionHooks {
  /** Resolve GPS, poll route, voice recording upload metadata, and other platform-specific fields. */
  readonly prepareMetadata?: (metadata: SurveySubmissionMetadata) => Promise<SurveySubmissionMetadata>;
  /** Fail closed when host-managed work (for example, file uploads) is not ready. */
  readonly assertReadyForSubmission?: () => void;
  /** Runs legacy UI follow-up after the shared save endpoint accepts a temporary save. */
  readonly onTemporarySaved?: (response: RuntimeSubmissionApiResponse) => void;
  readonly onPartialSuccess?: (
    partialQuestionUniqueId: string,
    response: RuntimeSubmissionApiResponse,
  ) => void;
  readonly onSuccess?: (response: RuntimeSubmissionApiResponse) => void;
  readonly onError?: (error: unknown) => void;
  /** Receives exceptions thrown by post-request callbacks without changing the persisted request outcome. */
  readonly onCallbackError?: (error: unknown) => void;
}

/**
 * Coordinates canonical payload construction and the generated Voting API call.
 * Platform-specific GPS/TUS/cookie/navigation behavior is injected explicitly.
 * ABP business errors retain their code/details/validation errors so hosts can
 * implement quota, authentication, and policy-specific recovery without parsing
 * a flattened message string.
 */
export class RuntimeSubmissionCoordinator {
  private inFlight = false;

  constructor(
    private readonly send: (dto: CreateVoterWithDetailsDto) => Observable<RuntimeSubmissionApiResponse>,
  ) {}

  get isSubmitting(): boolean {
    return this.inFlight;
  }

  async submit(
    definition: SurveyDefinition,
    session: SurveyRuntimeSessionSnapshot,
    metadata: SurveySubmissionMetadata,
    options: RuntimeSubmissionOptions = {},
    hooks: RuntimeSubmissionHooks = {},
  ): Promise<RuntimeSubmissionOutcome> {
    if (this.inFlight) return { status: 'rejected', reason: 'A submission is already in progress.' };

    this.inFlight = true;
    let build: RuntimeSubmissionResult | undefined;
    try {
      const prepared = hooks.prepareMetadata
        ? await hooks.prepareMetadata(metadata)
        : metadata;
      hooks.assertReadyForSubmission?.();
      build = buildSurveyRuntimeSubmission(definition, session, prepared, options);
      if (!build.payload.isValid || !build.payload.dto) {
        return {
          status: 'rejected',
          build,
          reason: build.payload.diagnostics.map((item) => item.message).join(' '),
        };
      }

      const response = await firstValueFrom(this.send(build.payload.dto));
      // ABP may return HTTP 200 with success=false. Preserve the complete
      // backend error instead of reducing it to a message-only Error.
      if (response?.success === false || hasAbpBusinessError(response?.error)) {
        const error = createBusinessFailure(response);
        this.invokeHook(hooks.onError, [error], hooks.onCallbackError);
        return { status: 'failed', build, error, response };
      }
      if (!response || typeof response !== 'object') {
        const error = new RuntimeSubmissionError('The server returned an empty or invalid submission response.');
        this.invokeHook(hooks.onError, [error], hooks.onCallbackError);
        return { status: 'failed', build, error };
      }

      if (prepared.temporarySave) {
        this.invokeHook(hooks.onTemporarySaved, [response], hooks.onCallbackError);
        return { status: 'temporary-saved', response, build };
      }
      if (prepared.isPartial && prepared.partialPayment) {
        this.invokeHook(
          hooks.onPartialSuccess,
          [prepared.partialPayment.partialRegisterFormQuestionUniqueId, response],
          hooks.onCallbackError,
        );
      } else {
        this.invokeHook(hooks.onSuccess, [response], hooks.onCallbackError);
      }
      return { status: 'submitted', response, build };
    } catch (caught) {
      const error = normalizeSubmissionError(caught);
      this.invokeHook(hooks.onError, [error], hooks.onCallbackError);
      return build
        ? { status: 'failed', build, error }
        : { status: 'rejected', reason: error.message || 'Submission preparation failed.' };
    } finally {
      this.inFlight = false;
    }
  }

  /** Post-request UI callbacks cannot roll back a request already accepted by the server. */
  private invokeHook<TArgs extends readonly unknown[]>(
    callback: ((...args: TArgs) => void) | undefined,
    args: TArgs,
    reporter?: (error: unknown) => void,
  ): void {
    if (!callback) return;
    try {
      callback(...args);
    } catch (error) {
      try { reporter?.(error); } catch { /* A diagnostic callback must not change the API outcome. */ }
    }
  }
}

function hasAbpBusinessError(error: AbpErrorPayload | null | undefined): boolean {
  return error !== null && error !== undefined && typeof error === 'object' &&
    (typeof error.message === 'string' || typeof error.code === 'string' ||
      typeof error.code === 'number' || Array.isArray(error.validationErrors));
}

function createBusinessFailure(response: RuntimeSubmissionApiResponse): RuntimeSubmissionError {
  const backend = response.error;
  return new RuntimeSubmissionError(
    backend?.message || response.message || 'The server rejected the survey submission.',
    {
      code: backend?.code,
      details: backend?.details,
      validationErrors: backend?.validationErrors,
    },
  );
}

function normalizeSubmissionError(error: unknown): RuntimeSubmissionError {
  if (error instanceof RuntimeSubmissionError) return error;
  const root = isRecord(error) ? error : undefined;
  const body = root && isRecord(root['error']) ? root['error'] : root;
  const message = readString(body?.['message']) ??
    (error instanceof Error ? error.message : undefined) ??
    'Submission request failed.';
  const status = typeof root?.['status'] === 'number' ? root['status'] as number : undefined;
  const code = typeof body?.['code'] === 'string' || typeof body?.['code'] === 'number'
    ? body['code'] as string | number
    : undefined;
  return new RuntimeSubmissionError(message, {
    code,
    details: readString(body?.['details']),
    validationErrors: Array.isArray(body?.['validationErrors'])
      ? body['validationErrors'] as AbpErrorPayload['validationErrors']
      : undefined,
    httpStatus: status,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
