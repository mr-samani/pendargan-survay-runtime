import { describe, expect, it } from 'vitest';
import { RuntimeSubmissionError } from './runtime-submission-coordinator';
import { formatRuntimeSubmissionError } from './runtime-submission-error';

describe('formatRuntimeSubmissionError', () => {
  it('preserves business code, details and validation members for quota/policy recovery', () => {
    const error = new RuntimeSubmissionError('Participation limit reached.', {
      code: 'POLL_QUOTA_EXCEEDED',
      details: 'This poll has no remaining capacity.',
      validationErrors: [{ message: 'Region is full.', members: ['regionId'] }],
      httpStatus: 200,
    });
    expect(formatRuntimeSubmissionError(error)).toBe(
      'Participation limit reached. — This poll has no remaining capacity. — Region is full. — regionId — Code: POLL_QUOTA_EXCEEDED',
    );
  });

  it('deduplicates repeated server messages and supplies a safe fallback', () => {
    expect(formatRuntimeSubmissionError(new RuntimeSubmissionError('Denied.', { details: 'Denied.' })))
      .toBe('Denied.');
    expect(formatRuntimeSubmissionError(new RuntimeSubmissionError(''))).toBe(
      'The server could not save your response.',
    );
  });
});
