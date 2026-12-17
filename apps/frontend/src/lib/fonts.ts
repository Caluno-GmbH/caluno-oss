import localFont from 'next/font/local';

const geologica = localFont({
  src: '../../../../packages/ui/src/fonts/geologica-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--font-geologica',
});

const sourceCodePro = localFont({
  src: '../../../../packages/ui/src/fonts/source-code-pro-latin-wght-normal.woff2',
  weight: '200 900',
  variable: '--font-source-code-pro',
  adjustFontFallback: false,
  preload: false,
});

export const fontVariables = `${geologica.variable} ${sourceCodePro.variable}`;
