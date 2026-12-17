'use client';

import { Button } from '@repo/ui';
import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

interface RequiredFormsBannerProps {
  count: number;
}

export function RequiredFormsBanner({ count }: RequiredFormsBannerProps) {
  const t = useTranslations('RequiredFormsBanner');
  const pathname = usePathname();

  if (pathname === '/required-forms') return null;

  return (
    <div
      role="alert"
      className="mb-6 flex flex-col gap-3 rounded-xl border border-alert bg-alert/10 px-4 py-3 text-foreground sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <TriangleAlert
          className="mt-0.5 size-5 shrink-0 text-alert"
          aria-hidden
        />
        <div className="space-y-0.5">
          <p className="font-semibold">{t('title', { count })}</p>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </div>
      <Button asChild variant="secondary" className="shrink-0">
        <Link
          href={`/required-forms?next=${encodeURIComponent(pathname || '/')}`}
        >
          {t('action')}
        </Link>
      </Button>
    </div>
  );
}
