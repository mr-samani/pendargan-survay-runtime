import type { RuntimeSubmissionError } from './runtime-submission-coordinator';

/** Keeps ABP quota/policy and validation details visible to the survey host. */
export function formatRuntimeSubmissionError(error: RuntimeSubmissionError): string {
  const parts = [error.message, error.details]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  for (const item of error.validationErrors ?? []) {
    if (item.message?.trim()) parts.push(item.message);
    if (item.members?.length) parts.push(item.members.join(', '));
  }
  if (error.code !== undefined && error.code !== null && String(error.code).trim()) {
    parts.push('Code: ' + String(error.code));
  }
  return [...new Set(parts)].join(' — ') || 'The server could not save your response.';
}
