'use client';

import { Button } from '@repo/ui';
import {
  BatteryFull,
  CalendarIcon,
  ClockIcon,
  EyeIcon,
  MapPinIcon,
  Signal,
  Wifi,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormatting } from '@/lib/formatting/use-formatting';
import type { ShiftDraft } from './draft';

interface Step2ShiftPreviewProps {
  shift?: Partial<ShiftDraft>;
  orgName?: string;
  imagePreviewUrl?: string | null;
}

export function Step2ShiftPreview({
  shift,
  orgName,
  imagePreviewUrl,
}: Step2ShiftPreviewProps) {
  const t = useTranslations('Onboarding.assignment');
  const tDetail = useTranslations('ShiftDetail');
  const { formatDate, formatTimeRange } = useFormatting();

  const hasContent = !!(shift?.name ?? imagePreviewUrl);
  const s = shift ?? {};

  return (
    <div className="flex justify-center px-4 py-6">
      <div
        className="relative rounded-[2.8rem] bg-neutral-900 ring-2 border-2 shadow-xl"
        style={{ width: 'min(38dvh, 380px)', aspectRatio: '9 / 19' }}
      >
        <div className="absolute inset-[6px] flex flex-col overflow-hidden rounded-[2.2rem] bg-background">
          <div className="flex shrink-0 items-center justify-between bg-card px-5 pb-1 pt-3">
            <span className="text-[10px] font-semibold tabular-nums text-foreground">
              9:41
            </span>
            <div className="flex items-center gap-1 text-foreground">
              <Signal className="size-3" aria-hidden />
              <Wifi className="size-3" aria-hidden />
              <BatteryFull className="size-3" aria-hidden />
            </div>
          </div>

          <div className="shrink-0 border-b border-border bg-card px-3 pb-2">
            <div className="flex items-center rounded-full bg-muted px-3 py-1.5">
              <span className="flex-1 truncate text-[11px] text-muted-foreground">
                {t('preview.shareUrl')}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-x-hidden overflow-y-auto">
            {hasContent ? (
              <div>
                {imagePreviewUrl ? (
                  <div className="relative h-36 w-full">
                    {/* biome-ignore lint/performance/noImgElement: local object URL — Next/Image does not support blob: URLs */}
                    <img
                      src={imagePreviewUrl}
                      alt=""
                      className="size-full object-cover"
                      aria-hidden
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    {s.name ? (
                      <h2 className="absolute bottom-0 left-0 p-3 text-base font-bold leading-tight text-white">
                        {s.name}
                      </h2>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex h-16 items-end bg-primary/10 px-4 pb-3">
                    <h2 className="text-base font-bold leading-tight text-foreground">
                      {s.name}
                    </h2>
                  </div>
                )}

                {s.startsAt && s.endsAt ? (
                  <div className="mx-3 mt-3 rounded-xl border border-border bg-card p-3">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 text-foreground">
                        <ClockIcon className="size-3.5 shrink-0" aria-hidden />
                        <span className="text-sm font-bold">
                          {formatTimeRange(s.startsAt, s.endsAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-foreground">
                        <CalendarIcon
                          className="size-3.5 shrink-0"
                          aria-hidden
                        />
                        <span className="text-xs font-bold">
                          {formatDate(
                            new Date(s.startsAt),
                            'weekdayDayMonthLong',
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-4 px-4 py-3">
                  {orgName ? (
                    <p className="text-xs text-muted-foreground">{orgName}</p>
                  ) : null}

                  {s.instructions ? (
                    <section>
                      <h3 className="text-xs font-bold text-foreground">
                        {tDetail('whatYouDoHeading')}
                      </h3>
                      <p className="mt-1 break-words whitespace-pre-line text-xs text-muted-foreground">
                        {s.instructions}
                      </p>
                    </section>
                  ) : null}

                  {s.location ? (
                    <div className="flex items-start gap-2 text-xs text-muted-foreground">
                      <MapPinIcon
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden
                      />
                      <span className="whitespace-pre-line">{s.location}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <EyeIcon
                  className="size-8 opacity-20 text-muted-foreground"
                  aria-hidden
                />
                <p className="text-sm text-muted-foreground">
                  {t('preview.placeholder')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('preview.placeholderSub')}
                </p>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-border bg-card px-4 pb-6 pt-3">
            <Button disabled className="w-full">
              {t('preview.join')}
            </Button>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {t('preview.joinCaption')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
