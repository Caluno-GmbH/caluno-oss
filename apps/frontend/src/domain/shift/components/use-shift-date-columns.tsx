'use client';

import { ShiftInstanceSortField } from '@repo/data';
import { ActionTooltip, Badge, cn, StatusCell, TextCell } from '@repo/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { parseISO } from 'date-fns';
import { Clock, Repeat, TriangleAlert, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header';
import type { DataTableFeatures } from '@/components/data-table/features';
import { getVisibilityConfig } from '@/domain/shift/lib/shift-badge-config';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { Link } from '@/i18n/navigation';
import { useFormatting } from '@/lib/formatting/use-formatting';
import type { ShiftDateRow } from '../lib/shift-date-row';
import { type ShiftListQuery, shiftDetailPath } from '../routes';
import { getStaffingState, staffingBadgeText } from '../staffing';
import { ShiftDateActions } from './shift-date-actions';

interface UseShiftDateColumnsOptions {
  orgUId: string;
  getRowHref: (row: ShiftDateRow) => string;
  returnQuery?: ShiftListQuery;
  /** Off on the series page: every row belongs to that series already. */
  showSeriesLink?: boolean;
  sortable?: boolean;
}

/** Columns of a date (shift instance) list: the Alle Einsätze list and a series' dates. */
export function useShiftDateColumns({
  orgUId,
  getRowHref,
  returnQuery,
  showSeriesLink = true,
  sortable = true,
}: UseShiftDateColumnsOptions) {
  const t = useTranslations('Shift');
  const { formatDate, formatTimeRange } = useFormatting();
  const visibilityConfig = useMemo(() => getVisibilityConfig(t), [t]);
  const recurringHint = t('table.recurringHint');

  return useMemo<ColumnDef<DataTableFeatures, ShiftDateRow>[]>(
    () => [
      {
        id: ShiftInstanceSortField.Title,
        accessorFn: (row) => row.title,
        // On the series page every row has the same name: nothing to sort.
        enableSorting: sortable && showSeriesLink,
        meta: {
          headerClassName: 'w-[27%]',
          cellClassName: 'w-[27%]',
        },
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('table.name')} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex min-w-0 items-center gap-3">
              <span className="min-w-0 flex-1 truncate">
                <Link
                  className="text-base text-foreground hover:underline"
                  href={getRowHref(item)}
                >
                  {item.title}
                </Link>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="flex size-5 items-center justify-center [&_svg]:size-5">
                  <EeClientSlot ee="pauschale-trailing" instanceId={item.id} />
                </span>
                {showSeriesLink ? (
                  <span className="flex size-5 items-center justify-center">
                    {item.isRecurring ? (
                      <ActionTooltip label={recurringHint}>
                        <Link
                          href={shiftDetailPath(
                            orgUId,
                            item.shiftId,
                            returnQuery,
                          )}
                          aria-label={recurringHint}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <Repeat className="size-5" aria-hidden="true" />
                        </Link>
                      </ActionTooltip>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </div>
          );
        },
      },
      {
        id: ShiftInstanceSortField.Date,
        accessorFn: (row) => row.actualStartsAt,
        enableSorting: sortable,
        meta: {
          headerClassName: 'w-[18%] whitespace-nowrap',
          cellClassName: 'w-[18%] whitespace-nowrap',
        },
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('table.time')} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          return (
            <TextCell className="whitespace-nowrap">
              {formatDate(
                parseISO(item.actualStartsAt),
                'weekdayDayMonthNumeric',
              )}
              {' · '}
              {formatTimeRange(
                parseISO(item.actualStartsAt),
                parseISO(item.actualEndsAt),
              )}
            </TextCell>
          );
        },
      },
      {
        id: 'location',
        enableSorting: false,
        meta: {
          headerClassName: 'w-[22%]',
          cellClassName: 'w-[22%]',
        },
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('table.location')} />
        ),
        cell: ({ row }) => {
          const item = row.original;
          return (
            <TextCell
              className={cn(
                'line-clamp-1',
                item.locationInherited && 'text-muted-foreground',
              )}
            >
              {item.resolvedLocation ?? ''}
            </TextCell>
          );
        },
      },
      {
        id: 'staffing',
        enableSorting: false,
        meta: {
          headerClassName: 'w-[10%]',
          cellClassName: 'w-[10%]',
        },
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('table.staffing')} />
        ),
        cell: ({ row }) => {
          const {
            resolvedMin: min,
            resolvedMax: max,
            filledCount: count,
            pendingCount,
          } = row.original;
          const state = getStaffingState(count, min, max);
          const variant =
            state === 'full'
              ? 'success'
              : state === 'alert'
                ? 'alert'
                : 'outline';
          const belowMin =
            state === 'alert' && min != null && count > 0 && count < min;
          const Icon = belowMin ? TriangleAlert : UsersRound;
          return (
            <StatusCell>
              <Badge variant={variant} className="gap-1">
                <Icon className="size-3.5" />
                {staffingBadgeText(count, min, max, state)}
              </Badge>
              {pendingCount > 0 && (
                <Badge
                  variant="neutral"
                  className="gap-1"
                  title={t('table.pendingCount', { count: pendingCount })}
                  aria-label={t('table.pendingCount', { count: pendingCount })}
                >
                  <Clock className="size-3.5" aria-hidden="true" />
                  {pendingCount}
                </Badge>
              )}
            </StatusCell>
          );
        },
      },
      {
        id: 'visibility',
        enableSorting: false,
        meta: {
          headerClassName: 'w-[10%]',
          cellClassName: 'w-[10%]',
        },
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('table.visibility')}
          />
        ),
        cell: ({ row }) => {
          const cfg = visibilityConfig[row.original.visibility];
          return (
            <StatusCell>
              <Badge variant={cfg.variant}>{cfg.label}</Badge>
            </StatusCell>
          );
        },
      },
      {
        id: 'actions',
        enableSorting: false,
        meta: {
          headerClassName: 'w-[136px] whitespace-nowrap',
          cellClassName: 'w-[136px] whitespace-nowrap',
        },
        header: () => null,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <ShiftDateActions
              orgUId={orgUId}
              shiftId={item.shiftId}
              instanceId={item.id}
              isRecurring={item.isRecurring}
              startsAt={item.actualStartsAt}
              endsAt={item.actualEndsAt}
            />
          );
        },
      },
    ],
    [
      t,
      orgUId,
      getRowHref,
      returnQuery,
      recurringHint,
      formatDate,
      formatTimeRange,
      visibilityConfig,
      showSeriesLink,
      sortable,
    ],
  );
}
