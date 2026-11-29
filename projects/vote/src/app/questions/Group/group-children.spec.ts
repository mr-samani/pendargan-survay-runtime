import { describe, expect, it, vi } from 'vitest';
import { isGroupChildVisible, projectGroupChildren } from './group-children';

describe('Group child projection', () => {
  it('uses runtime visibility before legacy canShow', () => {
    expect(isGroupChildVisible({ isActive: true, runtimeEndForm: false, runtimeVisibility: true, legacyVisibility: false })).toBe(true);
    expect(isGroupChildVisible({ isActive: true, runtimeEndForm: false, runtimeVisibility: false, legacyVisibility: true })).toBe(false);
  });
  it('falls back to legacy visibility only when runtime visibility is absent', () => {
    expect(isGroupChildVisible({ isActive: true, runtimeEndForm: false, legacyVisibility: true })).toBe(true);
    expect(isGroupChildVisible({ isActive: true, runtimeEndForm: false, legacyVisibility: false })).toBe(false);
  });
  it('excludes inactive and EndForm descendants while preserving source order', () => {
    const visible = { isActive: true, runtimeEndForm: () => false, runtimeVisibility: () => true, canShow: () => false };
    const hidden = { isActive: true, runtimeEndForm: () => true, runtimeVisibility: () => true, canShow: () => true };
    const inactive = { isActive: false, runtimeEndForm: () => false, runtimeVisibility: () => true, canShow: () => true };
    const result = projectGroupChildren([visible, hidden, inactive]);
    expect(result).toEqual([visible]);
    expect(Object.isFrozen(result)).toBe(true);
  });
  it('does not invoke legacy canShow when a runtime visibility value exists', () => {
    const canShow = vi.fn(() => true);
    projectGroupChildren([{ isActive: true, runtimeEndForm: () => false, runtimeVisibility: () => false, canShow }]);
    expect(canShow).not.toHaveBeenCalled();
  });
});
