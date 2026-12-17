import type { InstallPlatform } from './install-platform';

export type InstallHelpStepKey =
  | 'iosStep1'
  | 'iosStep2'
  | 'iosStep3'
  | 'macStep1'
  | 'macStep2'
  | 'macStep3'
  | 'manualStep1'
  | 'manualStep2'
  | 'inAppStep1'
  | 'inAppStep2';

export type InstallHelp = {
  titleKey: 'helpTitle' | 'macTitle' | 'inAppTitle';
  bodyKey: 'helpBody' | 'macBody' | 'inAppBody';
  stepKeys: readonly InstallHelpStepKey[];
};

const IOS_HELP: InstallHelp = {
  titleKey: 'helpTitle',
  bodyKey: 'helpBody',
  stepKeys: ['iosStep1', 'iosStep2', 'iosStep3'],
};

const MAC_HELP: InstallHelp = {
  titleKey: 'macTitle',
  bodyKey: 'macBody',
  stepKeys: ['macStep1', 'macStep2', 'macStep3'],
};

const MANUAL_HELP: InstallHelp = {
  titleKey: 'helpTitle',
  bodyKey: 'helpBody',
  stepKeys: ['manualStep1', 'manualStep2'],
};

const IN_APP_HELP: InstallHelp = {
  titleKey: 'inAppTitle',
  bodyKey: 'inAppBody',
  stepKeys: ['inAppStep1', 'inAppStep2'],
};

export function getInstallHelp(platform: InstallPlatform): InstallHelp {
  if (platform === 'ios') return IOS_HELP;
  if (platform === 'mac-safari') return MAC_HELP;
  if (platform === 'in-app') return IN_APP_HELP;
  return MANUAL_HELP;
}
