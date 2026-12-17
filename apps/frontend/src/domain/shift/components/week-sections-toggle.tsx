'use client';

import { Button } from '@repo/ui';
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { setSectionsOpen, useAllSectionsOpen } from '../week-open-sections';

type WeekSectionsToggleProps = {
  orgUId: string;
  /** Sections shown in the visible week, from `weekSectionIds`. */
  sectionIds: string[];
};

/** Opens or closes every volunteer and waitlist section of the visible week. */
export function WeekSectionsToggle({
  orgUId,
  sectionIds,
}: WeekSectionsToggleProps) {
  const t = useTranslations('Shift');
  const allOpen = useAllSectionsOpen(orgUId, sectionIds);

  if (sectionIds.length === 0) return null;

  const Icon = allOpen ? ChevronsDownUp : ChevronsUpDown;

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setSectionsOpen(orgUId, sectionIds, !allOpen)}
    >
      <Icon aria-hidden className="size-4" />
      {allOpen ? t('calendar.collapseAll') : t('calendar.expandAll')}
    </Button>
  );
}
