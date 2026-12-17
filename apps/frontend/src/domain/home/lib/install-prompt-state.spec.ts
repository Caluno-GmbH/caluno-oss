import { describe, expect, it } from 'bun:test';
import {
  afterInstalled,
  afterPromptUsed,
  type InstallPromptState,
  isInstallAvailable,
} from './install-prompt-state';

const initial: InstallPromptState = {
  detected: 'manual',
  hasDeferredPrompt: false,
  installed: false,
};

describe('isInstallAvailable', () => {
  it('is available for a browser that can install Caluno', () => {
    expect(isInstallAvailable(initial)).toBe(true);
  });

  it('is available when the browser captured a prompt even if no steps were detected', () => {
    expect(
      isInstallAvailable({
        ...initial,
        detected: 'unsupported',
        hasDeferredPrompt: true,
      }),
    ).toBe(true);
  });

  it('is not available when the browser cannot install and nothing was captured', () => {
    expect(isInstallAvailable({ ...initial, detected: 'unsupported' })).toBe(
      false,
    );
  });

  it('is not available once Caluno runs as an installed app', () => {
    expect(
      isInstallAvailable({
        ...initial,
        hasDeferredPrompt: true,
        installed: true,
      }),
    ).toBe(false);
  });
});

describe('afterInstalled', () => {
  it('hides the button and forgets the captured prompt', () => {
    expect(afterInstalled({ ...initial, hasDeferredPrompt: true })).toEqual({
      ...initial,
      hasDeferredPrompt: false,
      installed: true,
    });
  });
});

describe('afterPromptUsed', () => {
  it('forgets the captured prompt and keeps the detected platform', () => {
    expect(
      afterPromptUsed({ ...initial, detected: 'ios', hasDeferredPrompt: true }),
    ).toEqual({ ...initial, detected: 'ios', hasDeferredPrompt: false });
  });
});
