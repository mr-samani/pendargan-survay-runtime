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
  it('preserves source order and excludes inactive and EndForm descendants', () => {
    const items = [{ id: 'visible', active: true, ended: false }, { id: 'ended', active: true, ended: true }, { id: 'inactive', active: false, ended: false }];
    const result = projectGroupChildren(items, item => ({ isActive: item.active, runtimeEndForm: item.ended, runtimeVisibility: true, legacyVisibility: false }));
    expect(result.map(item => item.id)).toEqual(['visible']);
    expect(Object.isFrozen(result)).toBe(true);
  });
  it('does not evaluate legacy visibility when a runtime value exists', () => {
    const legacy = vi.fn(() => true);
    const result = projectGroupChildren([{ id: 1 }], () => {
      const runtimeVisibility = false;
      return { isActive: true, runtimeEndForm: false, runtimeVisibility,
        legacyVisibility: runtimeVisibility === undefined ? legacy() : false };
    });
    expect(result).toEqual([]);
    expect(legacy).not.toHaveBeenCalled();
  });
});
