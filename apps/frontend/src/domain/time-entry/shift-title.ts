interface ShiftTitleEntry {
  shiftInstance?: { master?: { title: string } | null } | null;
}

export function shiftTitle(entry: ShiftTitleEntry): string | null {
  return entry.shiftInstance?.master?.title?.trim() || null;
}
