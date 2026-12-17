import { describe, expect, it } from 'bun:test';
import { detectInstallPlatform } from './install-platform';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  macFirefox:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
  androidFirefox:
    'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  androidSamsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  androidWebview:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
  iphoneFacebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/500.0.0.0]',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0',
};

describe('detectInstallPlatform', () => {
  it('treats every iPhone browser as iOS', () => {
    expect(detectInstallPlatform(UA.iphoneSafari, 5)).toBe('ios');
    expect(detectInstallPlatform(UA.iphoneChrome, 5)).toBe('ios');
  });

  it('treats an iPad that reports a Mac as iOS', () => {
    expect(detectInstallPlatform(UA.macSafari, 5)).toBe('ios');
  });

  it('recognises Safari on a Mac', () => {
    expect(detectInstallPlatform(UA.macSafari, 0)).toBe('mac-safari');
  });

  it('does not mistake Chrome on a Mac for Safari', () => {
    expect(detectInstallPlatform(UA.macChrome, 0)).toBe('manual');
  });

  it('marks desktop Firefox as unsupported but not Android Firefox', () => {
    expect(detectInstallPlatform(UA.macFirefox, 0)).toBe('unsupported');
    expect(detectInstallPlatform(UA.androidFirefox, 5)).toBe('manual');
  });

  it('falls back to the generic steps for other browsers', () => {
    expect(detectInstallPlatform(UA.androidSamsung, 5)).toBe('manual');
  });

  it('detects in-app browsers where nothing can be installed', () => {
    expect(detectInstallPlatform(UA.androidWebview, 5)).toBe('in-app');
    expect(detectInstallPlatform(UA.iphoneFacebook, 5)).toBe('in-app');
    expect(detectInstallPlatform(UA.iphoneInstagram, 5)).toBe('in-app');
  });
});
