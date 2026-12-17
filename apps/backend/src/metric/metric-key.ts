/** Keys of the platform-wide metric snapshots. */
export const METRIC_KEY = {
  userAccounts: 'userAccounts',
  volunteeredHours: 'volunteeredHours',
  plannedHoursPast: 'plannedHoursPast',
  plannedHoursFuture: 'plannedHoursFuture',
} as const;

export type MetricKey = (typeof METRIC_KEY)[keyof typeof METRIC_KEY];
