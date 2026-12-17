import { Suspense } from 'react';
import { fetchOutstandingRequiredFormsCount } from '@/lib/required-forms-gate-server';
import { RequiredFormsBanner } from './required-forms-banner';

/** Renders nothing when no form is outstanding or the lookup failed (fail open). */
async function OutstandingRequiredFormsBanner() {
  const count = await fetchOutstandingRequiredFormsCount();
  if (!count) {
    return null;
  }
  return <RequiredFormsBanner count={count} />;
}

/** Streams the banner in so the lookup never blocks the surrounding layout. */
export function RequiredFormsBannerSlot() {
  return (
    <Suspense fallback={null}>
      <OutstandingRequiredFormsBanner />
    </Suspense>
  );
}
