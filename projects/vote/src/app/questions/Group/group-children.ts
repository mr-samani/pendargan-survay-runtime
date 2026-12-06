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

export function projectGroupChildren<T>(children: readonly T[], read: (child: T) => GroupChildVisibility): readonly T[] {
  return Object.freeze(children.filter(child => isGroupChildVisible(read(child))));
}
