const DEFAULT_SUPPORT_EMAIL = 'support@caluno.org';

// Read at call time: templates are imported before ConfigModule loads `.env`.
export function supportEmailAddress(): string {
  return process.env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL;
}

export const emailTheme = {
  brandName: 'Caluno',
  fontStack:
    "Geologica, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  colors: {
    primary: '#cb4a4c',
    primarySoft: 'rgba(203, 74, 76, 0.12)',
    primaryText: '#bf3e42',
    ink: '#323a49',
    muted: '#4d638c',
    border: '#cbd5e8',
    bg: '#f2f6f7',
    surface: '#ffffff',
    onBrand: '#ffffff',
  },
} as const;

export const DEFAULT_APP_URL = 'https://app.caluno.org';
