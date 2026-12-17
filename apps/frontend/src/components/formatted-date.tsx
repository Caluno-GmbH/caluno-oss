'use client';

import { useFormatting } from '@/lib/formatting/use-formatting';

export function FormattedDate({ date }: { date: Date | string }) {
  const { formatDate } = useFormatting();

  return <span>{formatDate(date)}</span>;
}
