import { PermissionKey } from '@repo/data';
import { getTranslations } from 'next-intl/server';
import { AdminPageHeader } from '@/components/admin-page-header';
import { CreateEventButton } from '@/domain/event/components/create-event-button';
import { EventCardGrid } from '@/domain/event/components/event-card-grid';
import { getDataClient } from '@/lib/data-client';
import { checkPermission } from '@/lib/permissions-server';

interface EventsPageProps {
  params: Promise<{ orgUId: string }>;
}

export default async function EventsPage({ params }: EventsPageProps) {
  const { orgUId } = await params;
  const [canEdit = false] = await checkPermission(
    orgUId,
    PermissionKey.ShiftEdit,
  );
  const t = await getTranslations('Event');
  const data = await getDataClient({ orgUId });
  const { items: events } = await data.event.findAll();

  return (
    <div className="flex flex-col h-full gap-4">
      <AdminPageHeader
        title={t('list.title')}
        subtitle={t('list.subtitle')}
        actions={canEdit ? <CreateEventButton orgUId={orgUId} /> : null}
      />

      <EventCardGrid events={events} orgUId={orgUId} canEdit={canEdit} />
    </div>
  );
}
