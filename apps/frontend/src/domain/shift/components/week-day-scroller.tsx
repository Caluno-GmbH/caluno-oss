'use client';

import type { ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { usePathname } from '@/i18n/navigation';
import { readDayScroll, writeDayScroll } from '../week-day-scroll';

type WeekDayScrollerProps = {
  orgUId: string;
  /** Identifies the week shown, so another week opens on Monday. */
  week: string;
  className?: string;
  children: ReactNode;
};

/** Horizontal day scroller that keeps its position when admins come back from an assignment. */
export function WeekDayScroller({
  orgUId,
  week,
  className,
  children,
}: WeekDayScrollerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const view = usePathname();

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = readDayScroll(orgUId, view, week);
  }, [orgUId, view, week]);

  return (
    <div
      ref={ref}
      className={className}
      onScroll={(event) =>
        writeDayScroll(orgUId, view, week, event.currentTarget.scrollLeft)
      }
    >
      {children}
    </div>
  );
}
