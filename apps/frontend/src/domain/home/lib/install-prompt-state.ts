import type { InstallPlatform } from './install-platform';

export type InstallPromptState = {
  /** The platform steps to fall back to when the browser has no prompt. */
  detected: InstallPlatform;
  /** Chrome and Edge hand us an event we can trigger once. */
  hasDeferredPrompt: boolean;
  /** Caluno already runs as an installed app. */
  installed: boolean;
};

// Show the button in every browser that can install Caluno, and whenever the
// browser has already offered its own install prompt (even if we could not
// detect steps for it).
export function isInstallAvailable(state: InstallPromptState): boolean {
  return (
    !state.installed &&
    (state.hasDeferredPrompt || state.detected !== 'unsupported')
  );
}

export function afterInstalled(state: InstallPromptState): InstallPromptState {
  return { ...state, hasDeferredPrompt: false, installed: true };
}

export function afterPromptUsed(state: InstallPromptState): InstallPromptState {
  return { ...state, hasDeferredPrompt: false };
}
