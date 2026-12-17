'use client';

import { type GetShiftDateListQuery, ShiftInstanceSortField } from '@repo/data';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { DataTable } from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import {
  pageParser,
  pageSizeParser,
} from '@/components/data-table/table-params';
import {
  getDateRowClassName,
  type ShiftDateRow,
  toDateRow,
} from '../lib/shift-date-row';
import { type ShiftListQuery, shiftInstanceDetailPath } from '../routes';
import { useShiftDateColumns } from './use-shift-date-columns';

// `page`, `pageSize` and `dir` already carry the Alle Einsätze state for the
// back link, so this table keeps its own under other names.
const URL_KEYS = {
  page: 'datesPage',
  pageSize: 'datesPageSize',
  dir: 'datesDir',
} as const;

const seriesDateListParams = {
  page: pageParser,
  pageSize: pageSizeParser,
  dir: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('asc'),
};

interface SeriesDateListProps {
  orgUId: string;
  dates: GetShiftDateListQuery['shiftInstances'];
  returnQuery?: ShiftListQuery;
}

/** Every date of one series, past ones included, sortable by date and paginated. */
export function SeriesDateList({
  orgUId,
  dates,
  returnQuery,
}: SeriesDateListProps) {
  const t = useTranslations('Shift');
  const [{ page, pageSize, dir }, setParams] = useQueryStates(
    seriesDateListParams,
    { shallow: true, urlKeys: URL_KEYS },
  );

  const rows = useMemo(
    () => dates.filter((date) => !date.isCancelled).map(toDateRow),
    [dates],
  );
  const getRowHref = useCallback(
    (row: ShiftDateRow) =>
      shiftInstanceDetailPath(orgUId, row.shiftId, row.id, returnQuery),
    [orgUId, returnQuery],
  );
  const columns = useShiftDateColumns({
    orgUId,
    getRowHref,
    returnQuery,
    showSeriesLink: false,
  });

  const sorting = useMemo<SortingState>(
    () => [{ id: ShiftInstanceSortField.Date, desc: dir === 'desc' }],
    [dir],
  );
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    void setParams({ dir: next[0]?.desc ? 'desc' : 'asc', page: 1 });
  };

  const size = Number(pageSize);
  // Clamp locally so the table never renders an out-of-range empty page;
  // DataTablePagination writes the clamped page back to the URL.
  const lastPage = Math.max(1, Math.ceil(rows.length / size));
  const pagination = {
    pageIndex: Math.min(page, lastPage) - 1,
    pageSize: size,
  };

  return (
    <div className="space-y-4">
      <DataTable
        mode="client"
        columns={columns}
        data={rows}
        emptyMessage={t('empty.title')}
        getRowClassName={getDateRowClassName}
        getRowHref={getRowHref}
        sorting={sorting}
        onSortingChange={onSortingChange}
        pagination={pagination}
        onPaginationChange={(updater) => {
          const next =
            typeof updater === 'function' ? updater(pagination) : updater;
          void setParams({
            page: next.pageIndex + 1,
            pageSize: String(next.pageSize) as '15' | '25' | '50' | '100',
          });
        }}
      />
      {rows.length > 0 ? (
        <DataTablePagination
          total={rows.length}
          name={t('page.paginationName')}
          shallow
          urlKeys={URL_KEYS}
        />
      ) : null}
    </div>
  );
}
