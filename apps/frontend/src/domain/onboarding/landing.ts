export function pickOnboardingInstanceId(
  instances: { id: string }[],
): string | null {
  return instances[0]?.id ?? null;
}

export function destination(
  rootId: string,
  shiftId: string | null,
  instanceId: string | null,
): string {
  if (!shiftId) return `/admin/${rootId}`;
  if (!instanceId) return `/admin/${rootId}/shifts/${shiftId}`;
  return `/admin/${rootId}/shifts/${shiftId}/instances/${instanceId}`;
}
