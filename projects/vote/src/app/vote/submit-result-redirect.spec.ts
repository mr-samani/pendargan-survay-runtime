import { describe, expect, it } from 'vitest';
import { resolveSubmitRedirectUrl } from './submit-result-redirect';

describe('submit result redirect', () => {
  it('normalizes a bare host and preserves incoming query parameters', () => {
    expect(resolveSubmitRedirectUrl('example.com/thanks?campaign=1', '?source=survey', 'https://app.test/'))
      .toBe('https://example.com/thanks?campaign=1&source=survey');
  });
  it('keeps relative paths on the current origin', () => {
    expect(resolveSubmitRedirectUrl('/thanks', '?token=x', 'https://app.test/'))
      .toBe('https://app.test/thanks?token=x');
  });
  it('rejects script and malformed targets', () => {
    expect(resolveSubmitRedirectUrl('javascript:alert(1)', '', 'https://app.test/')).toBeUndefined();
    expect(resolveSubmitRedirectUrl('http://[', '', 'https://app.test/')).toBeUndefined();
  });
});
