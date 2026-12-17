import {
  type GetWeeklyShiftsQuery,
  PermissionKey,
  ShiftFillFilter,
  SortOrder,
} from '@repo/data';
import { parseISO } from 'date-fns';
import { getTranslations } from 'next-intl/server';
import { AdminPageHeader } from '@/components/admin-page-header';
import { CreateShiftButton } from '@/domain/shift/components/create-shift-button';
import { EmptyShifts } from '@/domain/shift/components/empty-shifts';
import { ShiftCreatedDialog } from '@/domain/shift/components/shift-created-dialog';
import { ShiftTabSwitcher } from '@/domain/shift/components/shift-tab-switcher';
import { ShiftsTable } from '@/domain/shift/components/shifts-table';
import { WeekSectionsToggle } from '@/domain/shift/components/week-sections-toggle';
import { WeeklyCalendar } from '@/domain/shift/components/weekly-calendar';
import { WeeklyCalendarNav } from '@/domain/shift/components/weekly-calendar-nav';
import { getWeekRange } from '@/domain/shift/lib/shift-instances';
import { parseAsLocalDate } from '@/domain/shift/shifts-search-params';
import { shiftsSearchParamsCache } from '@/domain/shift/shifts-search-params.server';
import { weekSectionIds } from '@/domain/shift/week-section-ids';
import { orgHasShifts } from '@/domain/shift/weekplan';
import { getDataClient } from '@/lib/data-client';
import { requireOrgAccess } from '@/lib/org-context-server';
import { checkPermission } from '@/lib/permissions-server';

type ShiftViewType = 'weekplan' | 'shifts';

interface ShiftsPageProps {
  params: Promise<{ orgUId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseWeekStart(param: string | null | undefined): Date {
  const base = param ? parseISO(param) : new Date();
  const d = Number.isNaN(base.getTime()) ? new Date() : base;
  return new Date(getWeekRange(d).weekStart.getTime());
}

export default async function ShiftsPage({
  params,
  searchParams,
}: ShiftsPageProps) {
  const { orgUId } = await params;
  const rawSearchParams = await searchParams;

  await requireOrgAccess(orgUId);
  const [canManage] = await checkPermission(orgUId, PermissionKey.ShiftEdit);

  const {
    sort,
    dir,
    page,
    pageSize,
    q,
    dateFrom,
    dateTo,
    location,
    visibility,
    fill,
  } = shiftsSearchParamsCache.parse(rawSearchParams);

  const view =
    (rawSearchParams.view as ShiftViewType | undefined) ?? 'weekplan';
  const week =
    typeof rawSearchParams.week === 'string' ? rawSearchParams.week : undefined;

  const isWeekplan = view !== 'shifts';
  const weekStart = parseWeekStart(week);

  const t = await getTranslations('Shift');

  const data = await getDataClient({ orgUId });
  let instances: GetWeeklyShiftsQuery['weeklyShifts'] | null = null;
  let orgShiftTotal = 0;

  if (isWeekplan) {
    const { weekEnd } = getWeekRange(weekStart);
    instances = await data.shift.findForWeek(weekStart, weekEnd);
    if (instances.length > 0) {
      orgShiftTotal = instances.length;
    } else {
      orgShiftTotal = await data.shift.count();
    }
  }

  const showWeekplanCalendar = orgHasShifts(orgShiftTotal);

  if (!isWeekplan) {
    const limit = Number(pageSize);
    const [result, locationOptions] = await Promise.all([
      data.shift.findInstanceList({
        limit,
        offset: (page - 1) * limit,
        sort,
        order: dir === 'desc' ? SortOrder.Desc : SortOrder.Asc,
        search: q || null,
        dateFrom: dateFrom ? parseAsLocalDate.serialize(dateFrom) : undefined,
        dateTo: dateTo ? parseAsLocalDate.serialize(dateTo) : undefined,
        location: location || undefined,
        visibility: visibility ?? undefined,
        fill:
          fill === 'below'
            ? ShiftFillFilter.Below
            : fill === 'full'
              ? ShiftFillFilter.Full
              : undefined,
      }),
      data.shift.findLocations(),
    ]);

    const hasActiveFilters = Boolean(
      q || dateFrom || dateTo || location || visibility || fill,
    );
    // The list is limited to a date window, so an empty result doesn't mean
    // the org has no shifts — keep the toolbar so the window can be widened.
    const showTable =
      result.pagination.total > 0 ||
      hasActiveFilters ||
      orgHasShifts(await data.shift.count());

    return (
      <div className="flex flex-col h-full gap-4">
        <ShiftCreatedDialog />

        <AdminPageHeader
          title={t('page.title')}
          tabs={
            <ShiftTabSwitcher orgUId={orgUId} activeTab="shifts" week={week} />
          }
          actions={canManage ? <CreateShiftButton orgUId={orgUId} /> : null}
        />

        {showTable ? (
          <ShiftsTable
            dates={result.items}
            pagination={result.pagination}
            orgUId={orgUId}
            page={page}
            locationOptions={locationOptions}
          />
        ) : (
          <EmptyShifts>
            {canManage ? <CreateShiftButton orgUId={orgUId} /> : null}
          </EmptyShifts>
        )}
      </div>
    );
  }

  const sectionIds = weekSectionIds(instances ?? []);

  return (
    <div className="flex flex-col h-full gap-4">
      <ShiftCreatedDialog />

      <AdminPageHeader
        title={t('page.title')}
        tabs={
          <ShiftTabSwitcher orgUId={orgUId} activeTab="weekplan" week={week} />
        }
        actions={canManage ? <CreateShiftButton orgUId={orgUId} /> : null}
      >
        {showWeekplanCalendar ? (
          <div className="flex flex-col items-start gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center">
            <div>
              <WeekSectionsToggle orgUId={orgUId} sectionIds={sectionIds} />
            </div>
            <div className="flex lg:justify-center">
              <WeeklyCalendarNav
                weekStart={weekStart}
                pathname={`/admin/${orgUId}/shifts`}
                query={{ view: 'weekplan' }}
              />
            </div>
          </div>
        ) : null}
      </AdminPageHeader>

      {showWeekplanCalendar ? (
        <WeeklyCalendar
          instances={instances ?? []}
          canManage={canManage}
          weekStart={weekStart}
          orgUId={orgUId}
        />
      ) : (
        <EmptyShifts>
          {canManage ? <CreateShiftButton orgUId={orgUId} /> : null}
        </EmptyShifts>
      )}
    </div>
  );
}
