import { isUnauthenticatedDataError } from '@repo/data';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import { isAuthenticated } from './auth-server';
import { getDataClient } from './data-client';
import { logger } from './logger';
import { loadOutstandingFormsFailOpen } from './required-forms-gate';

export const fetchOutstandingRequiredForms = cache(async () =>
  loadOutstandingFormsFailOpen(
    async () => {
      const data = await getDataClient();
      return data.requirementForm.findMyOutstandingRequiredForms();
    },
    {
      rethrow: unstable_rethrow,
      onError: (error) =>
        logger.error({ err: error }, 'required forms gate query failed'),
    },
  ),
);

/** Banner-only lookup: a bare number, without resolving any form. */
export const fetchOutstandingRequiredFormsCount = cache(async () =>
  loadOutstandingFormsFailOpen(
    async () => {
      if (await isAuthenticated()) {
        const data = await getDataClient({ redirectOnUnauthenticated: false });
        return data.requirementForm.countMyOutstandingRequiredForms();
      }
      return null;
    },
    {
      rethrow: unstable_rethrow,
      onError: (error) => {
        if (isUnauthenticatedDataError(error)) return;
        logger.error({ err: error }, 'required forms banner query failed');
      },
    },
  ),
);
