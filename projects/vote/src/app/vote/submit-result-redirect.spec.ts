import { describe, expect, it } from 'vitest';
import { interpolateSubmitRedirectTemplate, resolveSubmitRedirectUrl } from './submit-result-redirect';

describe('submit result redirect', () => {
  it('normalizes a bare host and preserves incoming query parameters', () => {
    expect(resolveSubmitRedirectUrl('example.com/thanks?campaign=1', '?source=survey', 'https://app.test/'))
      .toBe('https://example.com/thanks?campaign=1&source=survey');
  });
  it('keeps relative paths on the current origin', () => {
    expect(resolveSubmitRedirectUrl('/thanks', '?token=x', 'https://app.test/'))
      .toBe('https://app.test/thanks?token=x');
  });
  it('expands active global-variable placeholders without injecting markup', () => {
    expect(interpolateSubmitRedirectTemplate(
      'https://example.com/[%Region%]?id=[%VoterId%]',
      [{ id: 'region', title: 'Region', isActive: true }, { id: 'voter', title: 'VoterId', isActive: true }],
      [{ id: 'region', value: 'North' }, { id: 'voter', value: 123 }],
    )).toBe('https://example.com/North?id=123');
  });
  it('leaves inactive and non-primitive values empty while preserving unknown tokens', () => {
    expect(interpolateSubmitRedirectTemplate(
      '/[%Inactive%]/[%Missing%]/[%Object%]',
      [{ id: 'inactive', title: 'Inactive', isActive: false }, { id: 'object', title: 'Object', isActive: true }],
      [{ id: 'object', value: { unsafe: true } }],
    )).toBe('/[%Inactive%]/[%Missing%]/');
  });
  it('rejects script and malformed targets', () => {
    expect(resolveSubmitRedirectUrl('javascript:alert(1)', '', 'https://app.test/')).toBeUndefined();
    expect(resolveSubmitRedirectUrl('http://[', '', 'https://app.test/')).toBeUndefined();
  });
});
