'use client';

import { Button, cn } from '@repo/ui';
import { isBefore } from 'date-fns';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import { useAppToday } from '@/lib/formatting/use-app-now';
import { useFormatting } from '@/lib/formatting/use-formatting';
import {
  getAdjacentWeekStart,
  getCurrentWeekStart,
  getDayInstances,
  getDaysForWeek,
} from '../lib/shift-instances';

interface ShiftDayPickerProps {
  instances: Array<{
    id: string;
    actualStartsAt: string;
    actualEndsAt: string;
  }>;
  selectedId: string;
  onSelect: (id: string) => void;
}

export function ShiftDayPicker({
  instances,
  selectedId,
  onSelect,
}: ShiftDayPickerProps) {
  const { formatDate } = useFormatting();
  const t = useTranslations('ShiftDetail');
  const today = useAppToday();
  const [weekStart, setWeekStart] = useState(() => {
    const selectedInstance = instances.find((i) => i.id === selectedId);
    return getCurrentWeekStart(
      selectedInstance ? new Date(selectedInstance.actualStartsAt) : today,
    );
  });
  // Follow the selection when it is changed from outside (e.g. the "next date"
  // button) so the selected day's week is always the one on display.
  const [syncedSelectedId, setSyncedSelectedId] = useState(selectedId);
  if (syncedSelectedId !== selectedId) {
    setSyncedSelectedId(selectedId);
    const selectedInstance = instances.find((i) => i.id === selectedId);
    if (selectedInstance) {
      const selectedWeekStart = getCurrentWeekStart(
        new Date(selectedInstance.actualStartsAt),
      );
      if (selectedWeekStart.getTime() !== weekStart.getTime()) {
        setWeekStart(selectedWeekStart);
      }
    }
  }
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const days = useMemo(() => getDaysForWeek(weekStart), [weekStart]);

  const dayStates = useMemo(
    () =>
      days.map((date) => {
        const dayInstances = getDayInstances(date, instances);
        const isPast = isBefore(date, today);
        return {
          date,
          instanceId: dayInstances[0]?.id,
          isSelected: dayInstances.some((i) => i.id === selectedId),
          hasInstance: dayInstances.length > 0,
          isPast,
        };
      }),
    [days, instances, selectedId, today],
  );

  const hasEarlier = true;
  const hasLater = true;

  const focusChip = (index: number) => {
    chipRefs.current[index]?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="grid grid-cols-7 gap-1.5 border-0 p-0">
        {dayStates.map(
          ({ date, instanceId, isSelected, hasInstance, isPast }, index) => {
            const disabled = !hasInstance || isPast;
            const showMonth = index === 0 || date.getDate() === 1;
            return (
              <div key={date.toISOString()} className="flex flex-col gap-1">
                <span className="h-5 whitespace-nowrap text-sm font-semibold text-foreground">
                  {showMonth ? formatDate(date, 'monthShort') : ''}
                </span>
                <button
                  ref={(el) => {
                    chipRefs.current[index] = el;
                  }}
                  type="button"
                  disabled={disabled}
                  aria-current={isSelected ? 'true' : undefined}
                  aria-disabled={disabled}
                  tabIndex={isSelected || (!disabled && index === 0) ? 0 : -1}
                  onClick={() => instanceId && onSelect(instanceId)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      focusChip(Math.min(index + 1, dayStates.length - 1));
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      focusChip(Math.max(index - 1, 0));
                    }
                  }}
                  className={cn(
                    'flex flex-col items-center gap-0.5 rounded-xl border py-2.5',
                    isSelected
                      ? 'border-2 border-primary bg-card'
                      : hasInstance
                        ? 'border-border bg-card'
                        : 'border-transparent bg-background opacity-40',
                    disabled &&
                      !isSelected &&
                      'cursor-not-allowed text-muted-foreground/50',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
                  )}
                >
                  <span className="text-xs font-medium text-muted-foreground">
                    {formatDate(date, 'weekdayNarrow')}
                  </span>
                  <span className="text-lg font-bold text-foreground">
                    {formatDate(date, 'dayNumeric')}
                  </span>
                </button>
              </div>
            );
          },
        )}
      </fieldset>

      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasEarlier}
          onClick={() => setWeekStart((d) => getAdjacentWeekStart(d, 'prev'))}
        >
          <ChevronLeftIcon className="size-4" />
          {t('earlier')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasLater}
          onClick={() => setWeekStart((d) => getAdjacentWeekStart(d, 'next'))}
        >
          {t('later')}
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>
    </div>
  );
}
