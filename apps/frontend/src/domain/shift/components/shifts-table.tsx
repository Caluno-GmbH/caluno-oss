'use client';

import type { PaginationInfo } from '@repo/data';
import {
  ExportTable,
  PermissionKey,
  ShiftFillFilter,
  ShiftInstanceSortField,
  ShiftSortField,
  ShiftVisibility,
  SortOrder,
} from '@repo/data';
import { useSdk } from '@repo/data/react';
import { Button, TableToolbar, ToggleGroup, ToggleGroupItem } from '@repo/ui';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';
import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { debounce, useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { DataTable } from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { SEARCH_DEBOUNCE_MS } from '@/components/data-table/table-params';
import { readSort, toSorting } from '@/components/data-table/table-sort';
import { ExportButton } from '@/components/export/export-button';
import { ExportLogLine } from '@/components/export/export-log-line';
import type { ShiftFilterField } from '@/domain/shift/lib/shift-active-filters';
import { buildShiftActiveFilters } from '@/domain/shift/lib/shift-active-filters';
import { getVisibilityConfig } from '@/domain/shift/lib/shift-badge-config';
import { useShiftExportColumns } from '@/domain/shift/shift-export-columns';
import { useAppToday } from '@/lib/formatting/use-app-now';
import { useFormatting } from '@/lib/formatting/use-formatting';
import { addDays } from '@/lib/formatting/zoned';
import {
  type ApiDateItem,
  getDateRowClassName,
  type ShiftDateRow,
  toDateRow,
} from '../lib/shift-date-row';
import { shiftInstanceDetailPath } from '../routes';
import { parseAsLocalDate, shiftsSearchParams } from '../shifts-search-params';
import { useShiftDateColumns } from './use-shift-date-columns';

interface ShiftsTableProps {
  dates: ApiDateItem[];
  pagination: PaginationInfo;
  orgUId: string;
  page?: number;
  locationOptions: string[];
}

export function ShiftsTable({
  dates,
  pagination,
  orgUId,
  page,
  locationOptions,
}: ShiftsTableProps) {
  const t = useTranslations('Shift');
  const { formatDate, formatDateRange } = useFormatting();

  const [
    { sort, dir, q, pageSize, location, visibility, dateFrom, dateTo, fill },
    setParams,
  ] = useQueryStates(shiftsSearchParams, { shallow: false });

  const sdk = useSdk();
  const exportColumns = useShiftExportColumns();

  // The list is server-paginated, so fetch every shift matching the current
  // filters (one page sized to the full total) to export the whole set, not
  // just the visible page. Mirrors the shifts page's GetShifts arg mapping.
  // Export is occurrence-level: expand each master to its instance ids so the
  // CSV mirrors the table's occurrence rows (including cancelled ones).
  const resolveAllFilteredShiftIds = useCallback(async (): Promise<
    string[]
  > => {
    const data = await sdk.GetShifts({
      limit: pagination.total > 0 ? pagination.total : 10000,
      offset: 0,
      sort:
        sort === ShiftInstanceSortField.Title
          ? ShiftSortField.Title
          : ShiftSortField.FirstDate,
      order: dir === 'desc' ? SortOrder.Desc : SortOrder.Asc,
      search: q || null,
      dateFrom: dateFrom ? parseAsLocalDate.serialize(dateFrom) : null,
      dateTo: dateTo ? parseAsLocalDate.serialize(dateTo) : null,
      location: location || null,
      visibility: visibility ?? null,
      fill:
        fill === 'below'
          ? ShiftFillFilter.Below
          : fill === 'full'
            ? ShiftFillFilter.Full
            : null,
    });
    return data.shifts.items.flatMap((item) =>
      item.instances.map((instance) => instance.id),
    );
  }, [
    sdk,
    pagination.total,
    sort,
    dir,
    q,
    dateFrom,
    dateTo,
    location,
    visibility,
    fill,
  ]);

  const returnQuery = useMemo(() => {
    const defaults = shiftsSearchParams;
    return {
      view: 'shifts' as const,
      ...(page && page > 1 ? { page: String(page) } : {}),
      ...(pageSize !== defaults.pageSize.defaultValue ? { pageSize } : {}),
      ...(sort !== defaults.sort.defaultValue ? { sort } : {}),
      ...(dir !== defaults.dir.defaultValue ? { dir } : {}),
      ...(q.trim() ? { q } : {}),
      ...(location ? { location } : {}),
      ...(visibility ? { visibility } : {}),
      ...(dateFrom ? { dateFrom: parseAsLocalDate.serialize(dateFrom) } : {}),
      ...(dateTo ? { dateTo: parseAsLocalDate.serialize(dateTo) } : {}),
      ...(fill ? { fill } : {}),
    };
  }, [
    page,
    pageSize,
    sort,
    dir,
    q,
    location,
    visibility,
    dateFrom,
    dateTo,
    fill,
  ]);

  const sorting = useMemo(() => toSorting(sort, dir), [sort, dir]);

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    const resolved = readSort(next, { sort, dir });
    void setParams({ ...resolved, page: 1 });
  };

  const visibilityConfig = useMemo(() => getVisibilityConfig(t), [t]);

  const rows = useMemo(() => dates.map(toDateRow), [dates]);

  // The backend windows the list to today → +31 days when no date filter is set.
  // Surface that default in the picker so it isn't a silent filter.
  const today = useAppToday();
  const defaultWindow = useMemo(
    () => ({ from: today, to: addDays(today, 31) }),
    [today],
  );

  const getRowHref = useCallback(
    (row: ShiftDateRow): string =>
      shiftInstanceDetailPath(orgUId, row.shiftId, row.id, returnQuery),
    [orgUId, returnQuery],
  );

  const columns = useShiftDateColumns({ orgUId, getRowHref, returnQuery });

  const filterLabels = useMemo(
    () => ({
      q: t('search.placeholder'),
      location: t('filter.location'),
      visibility: t('filter.visibility'),
      date: t('filter.date'),
      fill: t('filter.fill'),
    }),
    [t],
  );

  const formatActiveDateRange = (
    from: Date | null,
    to: Date | null,
  ): string => {
    if (from && to) return formatDateRange(from, to);
    if (from) return formatDate(from);
    if (to) return formatDate(to);
    return '';
  };

  const displayVisibility = (v: ShiftVisibility) => visibilityConfig[v].label;

  const displayFill = (f: 'below' | 'full') =>
    ({
      below: t('filter.fillUnderstaffed'),
      full: t('filter.fillFull'),
    })[f];

  const onClearField = (field: ShiftFilterField) => {
    if (field === 'fill') {
      void setParams({ fill: '', page: 1 });
    } else if (field === 'q') {
      void setParams({ q: '', page: 1 });
    } else if (field === 'location') {
      void setParams({ location: '', page: 1 });
    } else if (field === 'visibility') {
      void setParams({ visibility: null, page: 1 });
    } else if (field === 'date') {
      void setParams({ dateFrom: null, dateTo: null, page: 1 });
    }
  };

  const activeFilters = buildShiftActiveFilters({
    values: { q, location, visibility, dateFrom, dateTo, fill },
    labels: filterLabels,
    formatDateRange: formatActiveDateRange,
    displayVisibility,
    displayFill,
    onClear: onClearField,
  });

  const onClearAll = () => {
    void setParams({
      q: '',
      location: '',
      visibility: null,
      dateFrom: null,
      dateTo: null,
      fill: '',
      page: 1,
    });
  };

  const filtersActive = activeFilters.length > 0;

  const emptyState = filtersActive ? (
    <div className="flex flex-col items-center gap-3 py-4">
      <div className="space-y-1 text-center">
        <p className="font-medium text-foreground">{t('empty.noMatchTitle')}</p>
        <p className="text-muted-foreground text-sm">
          {t('empty.noMatchDescription')}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onClearAll}>
        {t('empty.clearFilters')}
      </Button>
    </div>
  ) : (
    t('empty.title')
  );

  const pageCount = Math.max(1, Math.ceil(pagination.total / pagination.limit));

  return (
    <div className="space-y-4">
      <TableToolbar
        activeFilters={activeFilters}
        onClearAll={onClearAll}
        resultCount={pagination.total}
        sheetTitle={t('filter.sheetTitle')}
        actions={[
          <ExportButton
            key="export"
            tableKind={ExportTable.Shifts}
            columns={exportColumns}
            permission={PermissionKey.ShiftEdit}
            getRowIds={resolveAllFilteredShiftIds}
          />,
        ]}
      >
        <TableToolbar.Search
          value={q}
          onChange={(v) => {
            void setParams(
              { q: v, page: 1 },
              { limitUrlUpdates: debounce(SEARCH_DEBOUNCE_MS) },
            );
          }}
          placeholder={t('search.placeholder')}
        />
        <TableToolbar.DateRange
          value={{
            from: dateFrom ?? defaultWindow.from,
            to: dateTo ?? defaultWindow.to,
          }}
          onChange={(v) => {
            void setParams({
              dateFrom: v.from ?? null,
              dateTo: v.to ?? null,
              page: 1,
            });
          }}
          placeholder={t('filter.datePlaceholder')}
        />
        <TableToolbar.Combobox
          value={location || undefined}
          onChange={(v) => void setParams({ location: v, page: 1 })}
          options={locationOptions}
          placeholder={t('filter.locationPlaceholder')}
          emptyText={t('filter.locationEmpty')}
          ariaLabel={t('filter.location')}
          icon={<MapPin />}
        />
        <ToggleGroup
          type="single"
          variant="outline"
          size="lg"
          spacing={0}
          value={visibility ?? 'all'}
          onValueChange={(v) => {
            if (!v) return;
            void setParams({
              visibility: v === 'all' ? null : (v as ShiftVisibility),
              page: 1,
            });
          }}
          aria-label={t('filter.visibility')}
        >
          <ToggleGroupItem value="all">
            {t('filter.visibilityAll')}
          </ToggleGroupItem>
          <ToggleGroupItem value={ShiftVisibility.InvitedMembers}>
            {t('filter.visibilityInviteOnly')}
          </ToggleGroupItem>
          <ToggleGroupItem value={ShiftVisibility.AllMembers}>
            {t('filter.visibilityOpen')}
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          type="single"
          variant="outline"
          size="lg"
          spacing={0}
          value={fill === 'below' || fill === 'full' ? fill : 'all'}
          onValueChange={(v) => {
            if (!v) return;
            void setParams({
              fill: v === 'all' ? '' : (v as 'below' | 'full'),
              page: 1,
            });
          }}
          aria-label={t('filter.fill')}
        >
          <ToggleGroupItem value="all">{t('filter.fillAll')}</ToggleGroupItem>
          <ToggleGroupItem value="below">
            {t('filter.fillUnderstaffed')}
          </ToggleGroupItem>
          <ToggleGroupItem value="full">{t('filter.fillFull')}</ToggleGroupItem>
        </ToggleGroup>
      </TableToolbar>
      <DataTable
        columns={columns}
        data={rows}
        pageCount={pageCount}
        sorting={sorting}
        onSortingChange={onSortingChange}
        emptyMessage={emptyState}
        getRowClassName={getDateRowClassName}
        getRowHref={getRowHref}
      />
      {pagination.total > 0 && rows.length > 0 && (
        <DataTablePagination
          total={pagination.total}
          name={t('page.paginationName')}
        />
      )}
      <ExportLogLine tableKind={ExportTable.Shifts} />
    </div>
  );
}
