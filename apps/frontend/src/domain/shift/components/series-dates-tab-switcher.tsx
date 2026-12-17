'use client';

import { Tabs, TabsList, TabsTrigger } from '@repo/ui';
import { CalendarRange, List } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

export type SeriesDatesTab = 'calendar' | 'list';

interface SeriesDatesTabSwitcherProps {
  pathname: string;
  activeTab: SeriesDatesTab;
  /** Query kept on switch (list state for "back", the calendar week). */
  query: Record<string, string>;
}

export function SeriesDatesTabSwitcher({
  pathname,
  activeTab,
  query,
}: SeriesDatesTabSwitcherProps) {
  const router = useRouter();
  const t = useTranslations('Shift.detail.tabs');

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(query);
    params.set('tab', value);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange}>
      <TabsList className="h-10 group-data-[orientation=horizontal]/tabs:h-10">
        <TabsTrigger value="calendar" className="text-base px-3">
          <CalendarRange />
          {t('calendar')}
        </TabsTrigger>
        <TabsTrigger value="list" className="text-base px-3">
          <List />
          {t('list')}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
