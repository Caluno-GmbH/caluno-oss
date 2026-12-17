export const CREATED_KEY = 'caluno.onboarding.created';
export const PENDING_ORG_KEY = 'caluno.onboarding.pending-org';

export type CreatedRecord = {
  userId: string;
  rootId: string;
  shiftId: string | null;
  instanceId: string | null;
};

export type PendingOrgRecord = {
  userId: string;
  orgId: string;
  rootId: string;
};

function read(key: string): unknown {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable
  }
}

function remove(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function readCreated(userId: string): CreatedRecord | null {
  const value = read(CREATED_KEY);
  if (
    !isRecord(value) ||
    value.userId !== userId ||
    typeof value.rootId !== 'string' ||
    !(typeof value.shiftId === 'string' || value.shiftId === null) ||
    !(typeof value.instanceId === 'string' || value.instanceId === null)
  ) {
    return null;
  }
  return value as CreatedRecord;
}

export function writeCreated(record: CreatedRecord): void {
  write(CREATED_KEY, record);
}

export function readPendingOrg(userId: string): PendingOrgRecord | null {
  const value = read(PENDING_ORG_KEY);
  if (
    !isRecord(value) ||
    value.userId !== userId ||
    typeof value.orgId !== 'string' ||
    typeof value.rootId !== 'string'
  ) {
    return null;
  }
  return value as PendingOrgRecord;
}

export function writePendingOrg(record: PendingOrgRecord): void {
  write(PENDING_ORG_KEY, record);
}

export function clearPendingOrg(): void {
  remove(PENDING_ORG_KEY);
}

export function clearCreationState(): void {
  remove(CREATED_KEY);
  remove(PENDING_ORG_KEY);
}
