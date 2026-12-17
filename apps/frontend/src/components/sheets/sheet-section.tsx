'use client';

import { AccordionContent, AccordionItem, AccordionTrigger } from '@repo/ui';
import type { ReactNode } from 'react';

/** One collapsible section of a side sheet; render inside an `Accordion`. */
export function SheetSection({
  value,
  title,
  children,
}: {
  value: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <AccordionItem value={value}>
      <AccordionTrigger className="text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:no-underline">
        {title}
      </AccordionTrigger>
      <AccordionContent>{children}</AccordionContent>
    </AccordionItem>
  );
}
