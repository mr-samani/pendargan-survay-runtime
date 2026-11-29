export interface GroupChildVisibility {
  readonly isActive: boolean;
  readonly runtimeEndForm: boolean;
  readonly runtimeVisibility?: boolean;
  readonly legacyVisibility: boolean;
}

/** Runtime visibility is authoritative; legacy canShow is only a fallback. */
export function isGroupChildVisible(child: GroupChildVisibility): boolean {
  if (!child.isActive || child.runtimeEndForm) return false;
  return child.runtimeVisibility === undefined ? child.legacyVisibility : child.runtimeVisibility;
}

export function projectGroupChildren<T extends {
  readonly isActive?: boolean;
  runtimeEndForm?: () => boolean;
  runtimeVisibility?: () => boolean | undefined;
  canShow?: () => boolean;
}>(children: readonly T[]): readonly T[] {
  return Object.freeze(children.filter(child => isGroupChildVisible({
    isActive: child.isActive === true,
    runtimeEndForm: child.runtimeEndForm?.() === true,
    runtimeVisibility: child.runtimeVisibility?.(),
    legacyVisibility: child.canShow?.() === true,
  })));
}
