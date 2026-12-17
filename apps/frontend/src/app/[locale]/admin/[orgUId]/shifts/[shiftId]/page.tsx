import {
  formatRrulePattern,
  isSingleOccurrenceRrule,
  PermissionKey,
} from '@repo/data';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@repo/ui';
import { isValid, parseISO } from 'date-fns';
import {
  Calendar,
  CalendarFold,
  CalendarSync,
  Clock,
  Clock10Icon,
  FileText,
  Inbox,
  LockKeyholeOpen,
  MapPin,
  Repeat,
  SquarePen,
  User,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { DetailCoverImage } from '@/components/detail-entity-image';
import { UserCard } from '@/components/user-card';
import { EventWeekEmptyNote } from '@/domain/event/components/event-week-empty-note';
import { findAdjacentShiftWeek } from '@/domain/event/lib/event-calendar-week';
import { SeriesDateList } from '@/domain/shift/components/series-date-list';
import {
  type SeriesDatesTab,
  SeriesDatesTabSwitcher,
} from '@/domain/shift/components/series-dates-tab-switcher';
import { ShiftRequiredFormsPopover } from '@/domain/shift/components/shift-required-forms-popover';
import { WeeklyCalendar } from '@/domain/shift/components/weekly-calendar';
import { WeeklyCalendarNav } from '@/domain/shift/components/weekly-calendar-nav';
import {
  getApprovalConfig,
  getVisibilityConfig,
} from '@/domain/shift/lib/shift-badge-config';
import { getWeekRange, toWeekParam } from '@/domain/shift/lib/shift-instances';
import {
  parseShiftListQuery,
  shiftDetailPath,
  shiftEditPath,
} from '@/domain/shift/routes';
import { EeClientSlot } from '@/edition/enterprise-client-slot';
import { Link } from '@/i18n/navigation';
import { getDataClient } from '@/lib/data-client';
import { getFormatting } from '@/lib/formatting/formatting-server';
import { checkPermission } from '@/lib/permissions-server';
import { requireFound } from '@/lib/require-found';
import { ShiftViewActionBar } from './shift-view-action-bar';

interface ShiftViewPageProps {
  params: Promise<{ orgUId: string; shiftId: string }>;
  searchParams: Promise<{
    view?: string;
    week?: string;
    page?: string;
    tab?: string;
  }>;
}

export default async function ShiftViewPage({
  params,
  searchParams,
}: ShiftViewPageProps) {
  const { orgUId, shiftId } = await params;
  const rawSearchParams = await searchParams;
  const returnQuery = parseShiftListQuery(rawSearchParams);

  const t = await getTranslations('Shift');
  const data = await getDataClient({ orgUId });
  const { formatDateTime, formatDate, formatTimeRange } = await getFormatting();
  const visibilityConfig = getVisibilityConfig(t);
  const shift = await requireFound(() => data.shift.findById(shiftId));

  const approvalConfig = getApprovalConfig(t, shift.joinRequiresApproval);

  const startsAt = new Date(shift.originalStartsAt);
  const endsAt = new Date(startsAt.getTime() + shift.durationMinutes * 60000);

  // Every date of the series in the week calendar, opening on the week of
  // the next upcoming date (or the last one once the series is over).
  const [canManage = false] = await checkPermission(
    orgUId,
    PermissionKey.ShiftEdit,
  );
  const dates = (await data.shift.findInstances(shiftId)).filter(
    (instance) => !instance.isCancelled,
  );
  const dateStarts = dates.map((instance) => instance.actualStartsAt);
  const now = new Date();
  // A series is over once its last date has ended, not its first.
  const isFinished = !dates.some(
    (instance) => parseISO(instance.actualEndsAt) > now,
  );
  const focusDate =
    dateStarts.find((start) => parseISO(start) >= now) ?? dateStarts.at(-1);
  const requestedWeek = rawSearchParams.week
    ? parseISO(rawSearchParams.week)
    : null;
  // Plain Date: a TZDate does not survive the trip to client components.
  const weekStart = new Date(
    getWeekRange(
      requestedWeek && isValid(requestedWeek)
        ? requestedWeek
        : focusDate
          ? parseISO(focusDate)
          : startsAt,
    ).weekStart.getTime(),
  );
  const activeTab: SeriesDatesTab =
    rawSearchParams.tab === 'list' ? 'list' : 'calendar';
  const [weekDates, dateList] = await Promise.all([
    activeTab === 'calendar'
      ? data.shift.findForWeek(
          weekStart,
          getWeekRange(weekStart).weekEnd,
          null,
          shiftId,
        )
      : Promise.resolve([]),
    activeTab === 'list'
      ? data.shift.findDateList(shiftId)
      : Promise.resolve(null),
  ]);
  const seriesPath = shiftDetailPath(orgUId, shiftId);
  // The calendar owns `week` here; carry the rest of the list state along.
  const navQuery: Record<string, string> = Object.fromEntries(
    Object.entries(returnQuery).filter(
      (entry): entry is [string, string] =>
        entry[0] !== 'week' && typeof entry[1] === 'string' && entry[1] !== '',
    ),
  );
  const tabQuery = rawSearchParams.week
    ? { ...navQuery, week: rawSearchParams.week }
    : navQuery;
  const adjacentWeek =
    activeTab === 'calendar' && weekDates.length === 0 && dateStarts.length > 0
      ? findAdjacentShiftWeek(dateStarts, weekStart)
      : null;

  return (
    <div className="@container space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex items-center gap-3">
            {!isSingleOccurrenceRrule(shift.rrule) ? (
              <Repeat
                className="size-6 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            ) : null}
            <h1 className="page-title line-clamp-2">{shift.title}</h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ShiftRequiredFormsPopover orgUId={orgUId} shiftId={shiftId} />
          <ShiftViewActionBar
            id={shiftId}
            organizationUnitId={orgUId}
            returnQuery={returnQuery}
          />
        </div>
      </div>

      {shift.imageUrl ? (
        <DetailCoverImage
          src={shift.imageUrl}
          alt={t('detail.imageAlt', { title: shift.title })}
          focalPoint={shift.imageFocalPoint}
        />
      ) : null}

      <div className="grid grid-cols-1 @3xl:grid-cols-3 gap-6 items-stretch">
        <div className="@3xl:col-span-2 h-full">
          <Card className="h-full">
            <CardHeader className="items-center">
              <CardTitle className="min-w-0 text-lg hyphens-auto">
                {t('detail.seriesInformationTitle')}
              </CardTitle>
              {canManage ? (
                <CardAction className="self-center">
                  <Button asChild variant="outline" size="sm">
                    <Link href={shiftEditPath(orgUId, shiftId)}>
                      <SquarePen />
                      {t('instanceDetail.editCta')}
                    </Link>
                  </Button>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                <li className="flex gap-2">
                  <Calendar className="text-muted-foreground shrink-0" />
                  <span>{formatDate(startsAt)}</span>
                </li>
                <li className="flex gap-2">
                  <Clock10Icon className="text-muted-foreground shrink-0" />
                  <span>{formatTimeRange(startsAt, endsAt)}</span>
                </li>
                <li className="flex gap-2">
                  <CalendarSync className="text-muted-foreground shrink-0" />
                  <span>{formatRrulePattern(shift.rrule)}</span>
                </li>
                <EeClientSlot ee="pauschale-row" shiftId={shiftId} />
                <li className="flex gap-2 items-center">
                  <LockKeyholeOpen className="text-muted-foreground shrink-0" />
                  <Badge variant={visibilityConfig[shift.visibility].variant}>
                    {visibilityConfig[shift.visibility].label}
                  </Badge>
                </li>
                <li className="flex gap-2 items-center">
                  <Inbox className="text-muted-foreground shrink-0" />
                  <Badge variant={approvalConfig.variant}>
                    {approvalConfig.label}
                  </Badge>
                </li>
                {shift.location && (
                  <li className="flex gap-2">
                    <MapPin className="text-muted-foreground shrink-0" />
                    <span>{shift.location}</span>
                  </li>
                )}
                {shift.instructions && (
                  <li className="flex gap-2">
                    <FileText className="text-muted-foreground shrink-0" />
                    <p className="whitespace-pre-wrap break-words min-w-0">
                      {shift.instructions}
                    </p>
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>
        </div>

        <aside className="h-full">
          <Card className="h-full">
            <CardContent>
              <dl className="space-y-4">
                <div>
                  <dt className="text-muted-foreground mb-2 flex gap-2 items-center">
                    <CalendarFold className="size-4 shrink-0" />{' '}
                    {t('detail.statusLabel')}
                  </dt>
                  <dd className="ml-6">
                    {isFinished ? (
                      <Badge variant="neutral">{t('status.finished')}</Badge>
                    ) : (
                      <Badge variant="success">{t('status.active')}</Badge>
                    )}
                  </dd>
                </div>

                {shift.createdBy && (
                  <div>
                    <dt className="text-muted-foreground mb-2 flex gap-2 items-center">
                      <User className="size-4 shrink-0" />{' '}
                      {t('detail.createdByLabel')}
                    </dt>
                    <dd className="ml-6">
                      <UserCard user={shift.createdBy} size="sm" hideEmail />
                    </dd>
                  </div>
                )}

                <div>
                  <dt className="text-muted-foreground mb-2 flex gap-2 items-center">
                    <Clock className="size-4 shrink-0" />{' '}
                    {t('detail.createdLabel')}
                  </dt>
                  <dd className="ml-6">
                    {formatDateTime(new Date(shift.createdAt))}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t('detail.datesTitle', { count: dateStarts.length })}
        </h2>
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-3 lg:items-center">
          <div className="justify-self-start">
            <SeriesDatesTabSwitcher
              pathname={seriesPath}
              activeTab={activeTab}
              query={tabQuery}
            />
          </div>
          <div className="justify-self-center">
            {activeTab === 'calendar' ? (
              <WeeklyCalendarNav
                weekStart={weekStart}
                pathname={seriesPath}
                query={navQuery}
              />
            ) : null}
          </div>
        </div>
        {dateList ? (
          <SeriesDateList
            orgUId={orgUId}
            dates={dateList}
            returnQuery={returnQuery}
          />
        ) : (
          <div className="relative">
            <WeeklyCalendar
              instances={weekDates}
              canManage={canManage}
              weekStart={weekStart}
              orgUId={orgUId}
            />
            {adjacentWeek ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                <EventWeekEmptyNote
                  href={shiftDetailPath(orgUId, shiftId, {
                    ...navQuery,
                    week: toWeekParam(adjacentWeek.weekStart),
                  })}
                  direction={adjacentWeek.direction}
                />
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
