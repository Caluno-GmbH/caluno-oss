'use client';

import { useVolunteerShiftActivity } from '@repo/data/react';
import { Badge, Button, cn, SegmentedControl, Skeleton } from '@repo/ui';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  type ActivityEntry,
  type ActivityStatus,
  activityRange,
  type PlannedHours,
  summarizeActivity,
} from './volunteer-activity';

type BadgedStatus = Extract<ActivityStatus, 'attended' | 'cancelled'>;

const STATUS_LABEL = {
  attended: 'statusAttended',
  cancelled: 'statusCancelled',
} as const satisfies Record<BadgedStatus, string>;

const VISIBLE = 4;

function StatTile({
  caption,
  hours,
}: {
  caption: string;
  hours: PlannedHours;
}) {
  const t = useTranslations('Volunteer.sheet.activity');
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-muted/30 p-2 sm:p-3">
      <span className="truncate text-xs text-muted-foreground">{caption}</span>
      <span className="whitespace-nowrap text-base font-bold tabular-nums leading-none sm:text-lg">
        {t('hours', { hours: hours.total })}
      </span>
      <span className="text-xs text-muted-foreground leading-tight">
        {t('statPlanned')}
      </span>
      <span className="mt-1 border-t border-border/60 pt-1 text-xs text-muted-foreground leading-tight">
        {t('statUpcoming', { hours: hours.upcoming })}
      </span>
    </div>
  );
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const t = useTranslations('Volunteer.sheet.activity');
  const format = useFormatter();
  const hours = (entry.end.getTime() - entry.start.getTime()) / 3_600_000;

  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-md border px-3 py-2',
        entry.status === 'cancelled' && 'border-dashed text-muted-foreground',
      )}
    >
      <div className="flex w-11 shrink-0 flex-col items-center leading-tight">
        <span className="text-[11px] uppercase text-muted-foreground">
          {format.dateTime(entry.start, { weekday: 'short' })}
        </span>
        <span className="text-sm font-semibold tabular-nums">
          {format.dateTime(entry.start, { day: '2-digit', month: '2-digit' })}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate text-sm font-medium',
            entry.status === 'cancelled' && 'line-through',
          )}
        >
          {entry.title}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {format.dateTimeRange(entry.start, entry.end, {
            hour: '2-digit',
            minute: '2-digit',
          })}
          {' · '}
          {t('hours', { hours })}
          {entry.location && ` · ${entry.location}`}
        </p>
      </div>
      {(entry.status === 'attended' || entry.status === 'cancelled') && (
        <Badge variant="outline" className="shrink-0">
          {t(STATUS_LABEL[entry.status])}
        </Badge>
      )}
    </li>
  );
}

export function VolunteerActivitySection({ userId }: { userId: string }) {
  const t = useTranslations('Volunteer.sheet.activity');
  const [range] = useState(() => activityRange(new Date()));
  const { data, isPending, isError } = useVolunteerShiftActivity(
    userId,
    range.from,
    range.until,
  );
  const activity = useMemo(() => summarizeActivity(data ?? []), [data]);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [expanded, setExpanded] = useState(false);
  const now = new Date();
  const month = useFormatter().dateTime(now, { month: 'long' });
  const year = now.getFullYear();

  if (isPending) {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-9" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (isError) {
    return <p className="text-sm text-muted-foreground">{t('loadError')}</p>;
  }

  const list = tab === 'upcoming' ? activity.upcoming : activity.past;
  const shown = expanded ? list : list.slice(0, VISIBLE);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <StatTile caption={t('statWeek')} hours={activity.week} />
        <StatTile caption={month} hours={activity.month} />
        <StatTile caption={String(year)} hours={activity.year} />
      </div>

      <SegmentedControl
        value={tab}
        onChange={(value) => {
          setTab(value as 'upcoming' | 'past');
          setExpanded(false);
        }}
        options={[
          {
            value: 'upcoming',
            label: t('tabUpcoming', { count: activity.upcoming.length }),
          },
          {
            value: 'past',
            label: t('tabPast', { count: activity.past.length }),
          },
        ]}
      />

      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(tab === 'upcoming' ? 'emptyUpcoming' : 'emptyPast')}
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((entry) => (
            <ActivityRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}

      {list.length > VISIBLE && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? t('showLess') : t('showAll', { count: list.length })}
        </Button>
      )}
    </div>
  );
}
