export type InstallPlatform =
  'ios' | 'mac-safari' | 'in-app' | 'unsupported' | 'manual';

// Common in-app browsers (Instagram, Facebook, …); Android WebViews are
// matched separately below.
const IN_APP_BROWSER =
  /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|LinkedInApp|Snapchat|Pinterest|musical_ly|BytedanceWebview|WhatsApp/i;

function isInAppBrowser(userAgent: string) {
  return (
    IN_APP_BROWSER.test(userAgent) ||
    (/Android/.test(userAgent) && /;\s*wv\)/.test(userAgent))
  );
}

// Browsers without an install dialog get written steps; desktop Firefox
// cannot install web apps at all, so it gets no button.
export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints: number,
): InstallPlatform {
  // Nothing can be installed from an in-app webview, so ask for a real browser
  // before showing the platform steps.
  if (isInAppBrowser(userAgent)) {
    return 'in-app';
  }

  const isMac = /Macintosh/.test(userAgent);
  if (/iPad|iPhone|iPod/.test(userAgent) || (isMac && maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/Firefox\//.test(userAgent) && !/Android|Mobile/.test(userAgent)) {
    return 'unsupported';
  }
  if (
    isMac &&
    /Safari\//.test(userAgent) &&
    !/Chrome|Chromium|Edg|OPR|Firefox/.test(userAgent)
  ) {
    return 'mac-safari';
  }
  return 'manual';
}
