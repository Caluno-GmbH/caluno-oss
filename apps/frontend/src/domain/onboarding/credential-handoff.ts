export type PendingSignup = {
  email: string;
  password: string;
  firstname: string;
  lastname: string;
};

export type Step3Mode = 'signup' | 'login';

export const STEP3_MODE_KEY = 'caluno.onboarding.step3-mode';
export const READY_TO_CREATE_KEY = 'caluno.onboarding.ready-to-create';

// Credentials and the picked shift image are held in module memory only: they
// survive client-side navigation between funnel steps but never touch web
// storage, and a reload drops them.
let pendingSignup: PendingSignup | null = null;
let pendingShiftImage: File | null = null;

export function storePendingSignup(creds: PendingSignup): void {
  pendingSignup = { ...creds };
  returnedSignupDetails = null;
}

export function readPendingSignup(): PendingSignup | null {
  return pendingSignup;
}

export function clearPendingSignup(): void {
  pendingSignup = null;
}

export type ReturnedSignupDetails = Omit<PendingSignup, 'password'>;

let returnedSignupDetails: ReturnedSignupDetails | null = null;

// Keeps everything but the password when step 4 sends the user back to fix
// their account details.
export function returnSignupDetails(): void {
  if (pendingSignup) {
    const { password: _password, ...details } = pendingSignup;
    returnedSignupDetails = details;
  }
  pendingSignup = null;
}

export function readReturnedSignupDetails(): ReturnedSignupDetails | null {
  return returnedSignupDetails;
}

export function storePendingShiftImage(file: File | null): void {
  pendingShiftImage = file;
}

export function readPendingShiftImage(): File | null {
  return pendingShiftImage;
}

function setSessionFlag(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // storage unavailable (SSR, sandboxed, private mode quota)
  }
}

function readSessionFlag(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeSessionFlag(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}

export function markStep3Done(mode: Step3Mode): void {
  setSessionFlag(STEP3_MODE_KEY, mode);
}

export function readStep3Mode(): Step3Mode | null {
  const raw = readSessionFlag(STEP3_MODE_KEY);
  return raw === 'signup' || raw === 'login' ? raw : null;
}

export function clearStep3Mode(): void {
  removeSessionFlag(STEP3_MODE_KEY);
}

export function markReadyToCreate(): void {
  setSessionFlag(READY_TO_CREATE_KEY, '1');
}

export function isReadyToCreate(): boolean {
  return readSessionFlag(READY_TO_CREATE_KEY) === '1';
}

export function clearReadyToCreate(): void {
  removeSessionFlag(READY_TO_CREATE_KEY);
}
