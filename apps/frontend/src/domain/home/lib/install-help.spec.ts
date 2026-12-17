import { describe, expect, it } from 'bun:test';
import { getInstallHelp } from './install-help';

describe('getInstallHelp', () => {
  it('uses the iPhone steps for iOS', () => {
    expect(getInstallHelp('ios')).toEqual({
      titleKey: 'helpTitle',
      bodyKey: 'helpBody',
      stepKeys: ['iosStep1', 'iosStep2', 'iosStep3'],
    });
  });

  it('uses the Dock steps for Safari on a Mac', () => {
    expect(getInstallHelp('mac-safari')).toEqual({
      titleKey: 'macTitle',
      bodyKey: 'macBody',
      stepKeys: ['macStep1', 'macStep2', 'macStep3'],
    });
  });

  it('uses the generic steps for other browsers', () => {
    expect(getInstallHelp('manual')).toEqual({
      titleKey: 'helpTitle',
      bodyKey: 'helpBody',
      stepKeys: ['manualStep1', 'manualStep2'],
    });
  });

  it('asks for a real browser inside an in-app webview', () => {
    expect(getInstallHelp('in-app')).toEqual({
      titleKey: 'inAppTitle',
      bodyKey: 'inAppBody',
      stepKeys: ['inAppStep1', 'inAppStep2'],
    });
  });

  it('falls back to the generic steps for unsupported browsers', () => {
    expect(getInstallHelp('unsupported')).toEqual({
      titleKey: 'helpTitle',
      bodyKey: 'helpBody',
      stepKeys: ['manualStep1', 'manualStep2'],
    });
  });
});
