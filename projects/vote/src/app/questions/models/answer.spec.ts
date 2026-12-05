import { describe, expect, it } from 'vitest';
import { AnswerModel } from './Answer';

describe('AnswerModel runtime title', () => {
  it('keeps the API title immutable while exposing a reactive interpolated title', () => {
    const answer = new AnswerModel({ uniqueId: 'option-1', title: 'Original [%count%]' } as never);

    expect(answer.originalTitle).toBe('Original [%count%]');
    expect(answer.effectiveTitle()).toBe('Original [%count%]');

    answer.setRuntimeTitle('Original 12');
    expect(answer.effectiveTitle()).toBe('Original 12');
    expect(answer.title).toBe('Original [%count%]');

    answer.setRuntimeTitle(undefined);
    expect(answer.effectiveTitle()).toBe('Original [%count%]');
  });
});
