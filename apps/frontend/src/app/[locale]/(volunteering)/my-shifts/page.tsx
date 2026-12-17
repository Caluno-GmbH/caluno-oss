import { SortOrder } from '@repo/data';
import { getNow } from 'next-intl/server';
import { MyShiftsView } from '@/domain/home/components/my-shifts-view';
import { getDataClient } from '@/lib/data-client';
import { startOfDay } from '@/lib/formatting/zoned';

interface MyShiftsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function MyShiftsPage({ params }: MyShiftsPageProps) {
  await params;
  const client = await getDataClient();
  const myShiftInstancesPage = await client.shift.findMyShiftInstances({
    startsAfter: startOfDay(await getNow()),
    order: SortOrder.Asc,
    limit: 15,
    includeIntended: true,
  });

  return <MyShiftsView initialFuturePage={myShiftInstancesPage} />;
}
