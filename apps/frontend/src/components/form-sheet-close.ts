/** Closing a sheet with unsaved input asks first; saving or an untouched form closes straight away. */
export function shouldConfirmClose({
  nextOpen,
  dirty,
  pending,
}: {
  nextOpen: boolean;
  dirty: boolean;
  pending: boolean;
}): boolean {
  return !nextOpen && dirty && !pending;
}

/**
 * True when react-hook-form's `dirtyFields` marks any field. Unlike
 * `isDirty`, it ignores values that code sets without user input.
 */
export function hasDirtyFields(dirtyFields: unknown): boolean {
  if (dirtyFields === true) return true;
  if (Array.isArray(dirtyFields)) return dirtyFields.some(hasDirtyFields);
  if (dirtyFields && typeof dirtyFields === 'object') {
    return Object.values(dirtyFields).some(hasDirtyFields);
  }
  return false;
}

/** True when a list of ids kept outside the form differs from where it started, ignoring order. */
export function idsChanged(initial: string[], current: string[]): boolean {
  if (initial.length !== current.length) return true;
  const start = new Set(initial);
  return current.some((id) => !start.has(id));
}
