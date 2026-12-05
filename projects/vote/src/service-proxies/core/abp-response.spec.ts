import { describe, expect, it } from 'vitest';
import { AbpBusinessError, unwrapAbpResult } from './abp-response';
describe('unwrapAbpResult', () => {
  it('unwraps a successful ABP result envelope', () => {
    const dto = { formSections: [{ formSectionUniqueId: 'section' }] };
    expect(unwrapAbpResult({ success: true, result: dto })).toBe(dto);
  });
  it('keeps direct DTO responses compatible', () => {
    const dto = { formSections: [{ formSectionUniqueId: 'section' }] };
    expect(unwrapAbpResult(dto)).toBe(dto);
  });
  it('unwraps result-only envelopes used by older endpoints', () => {
    const dto = { value: 42 };
    expect(unwrapAbpResult({ result: dto })).toBe(dto);
  });
  it('rejects failed ABP envelopes and preserves backend diagnostics', () => {
    expect(() => unwrapAbpResult({
      success: false,
      error: { message: 'Quota exceeded', details: 'Capacity reached.', code: 'REGION_QUOTA',
        validationErrors: [{ message: 'Choose another region', members: ['regionUniqueId'] }] },
    })).toThrow(AbpBusinessError);
    try {
      unwrapAbpResult({
        success: false,
        error: { message: 'Quota exceeded', details: 'Capacity reached.', code: 'REGION_QUOTA',
          validationErrors: [{ message: 'Choose another region', members: ['regionUniqueId'] }] },
      });
    } catch (error) {
      expect(error).toMatchObject({
        message: 'Quota exceeded', code: 'REGION_QUOTA', details: 'Capacity reached.',
        validationErrors: [{ message: 'Choose another region', members: ['regionUniqueId'] }],
      });
    }
  });
  it('rejects a successful envelope without its required DTO payload', () => {
    expect(() => unwrapAbpResult({ success: true })).toThrow('did not contain a result payload');
  });
  it('does not silently turn an unsuccessful response into an empty DTO', () => {
    expect(() => unwrapAbpResult({ success: false })).toThrow('The server rejected the request.');
  });
});
