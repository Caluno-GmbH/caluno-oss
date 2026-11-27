'use client';

import { type ComponentType, useEffect, useState } from 'react';

type ClientSlots = Record<string, ComponentType<Record<string, unknown>>>;

let cached: Promise<ClientSlots | null> | null = null;

function loadClientSlots(): Promise<ClientSlots | null> {
  // `turbopackOptional` keeps the module in the graph when `src/ee` exists and
  // suppresses the resolve error on OSS checkouts where it is stripped.
  cached ??= import(/* turbopackOptional: true */ '@/ee/client-slots')
    .then((mod) => mod.eeClientSlots as ClientSlots)
    .catch(() => null);
  return cached;
}

/**
 * Inline EE UI slot for Client Components (the server `<EeSlot />` cannot be
 * rendered from the client). Resolves `ee` against `@/ee/client-slots`
 * (`eeClientSlots`) and renders nothing when EE/the slot is absent.
 * Extra props are forwarded to the slot component.
 */
export function EeClientSlot({
  ee,
  ...props
}: { ee: string } & Record<string, unknown>) {
  const [Component, setComponent] = useState<ComponentType<
    Record<string, unknown>
  > | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadClientSlots().then((slots) => {
      const next = slots?.[ee];
      if (!cancelled && next) setComponent(() => next);
    });
    return () => {
      cancelled = true;
    };
  }, [ee]);

  return Component ? <Component {...props} /> : null;
}
