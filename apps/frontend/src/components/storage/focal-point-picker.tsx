/* biome-ignore-all lint/performance/noImgElement: previews of freshly uploaded files; next/image would need every storage host configured */
'use client';

import { Button } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import {
  CENTER,
  type FocalPoint,
  focalPointFromPointer,
  nudgeFocalPoint,
  toObjectPosition,
} from '@/lib/focal-point';

export type FocalPlacementSet = 'eventCover' | 'shiftImage';

type PlacementKey =
  | 'eventPagePhone'
  | 'eventPageDesktop'
  | 'discoverAssignments'
  | 'eventOverview'
  | 'assignmentPagePhone'
  | 'assignmentPageDesktop'
  | 'assignmentDetail';

interface Placement {
  key: PlacementKey;
  audience: 'volunteer' | 'organizer';
  /** Preview box in px, proportional to the real slot. */
  width: number;
  height: number;
}

const PAGE_PHONE = { width: 144, height: 92 };
const PAGE_DESKTOP = { width: 144, height: 34 };

const PLACEMENTS: Record<FocalPlacementSet, Placement[]> = {
  eventCover: [
    { key: 'eventPagePhone', audience: 'volunteer', ...PAGE_PHONE },
    { key: 'eventPageDesktop', audience: 'volunteer', ...PAGE_DESKTOP },
    {
      key: 'discoverAssignments',
      audience: 'volunteer',
      width: 144,
      height: 50,
    },
    { key: 'eventOverview', audience: 'organizer', width: 144, height: 72 },
  ],
  shiftImage: [
    { key: 'assignmentPagePhone', audience: 'volunteer', ...PAGE_PHONE },
    { key: 'assignmentPageDesktop', audience: 'volunteer', ...PAGE_DESKTOP },
    {
      key: 'assignmentDetail',
      audience: 'organizer',
      width: 144,
      height: 36,
    },
  ],
};

interface FocalPointPickerProps {
  src: string;
  value: FocalPoint | null;
  onChange: (point: FocalPoint | null) => void;
  placements: FocalPlacementSet;
}

export function FocalPointPicker({
  src,
  value,
  onChange,
  placements,
}: FocalPointPickerProps) {
  const t = useTranslations('Storage.focalPoint');
  const frameRef = useRef<HTMLButtonElement>(null);
  const point = value ?? CENTER;
  const objectPosition = toObjectPosition(value);
  // Screen readers hear the position when a move finishes (key press or
  // pointer release), not on every pointermove of a drag.
  const [announced, setAnnounced] = useState(point);

  const update = (event: React.PointerEvent) => {
    const rect = frameRef.current?.getBoundingClientRect();
    const next = rect && focalPointFromPointer(event, rect);
    if (next) {
      onChange(next);
    }
  };

  const nudge = (event: React.KeyboardEvent) => {
    const next = nudgeFocalPoint(value, event.key, event.shiftKey);
    if (!next) {
      return;
    }
    event.preventDefault();
    onChange(next);
    setAnnounced(next);
  };

  const renderList = (audience: Placement['audience']) => (
    <ul className="space-y-3">
      {PLACEMENTS[placements]
        .filter((placement) => placement.audience === audience)
        .map((placement) => (
          <li
            key={placement.key}
            className="grid grid-cols-[144px_1fr] items-center gap-3"
          >
            <img
              src={src}
              alt=""
              className="rounded-md border object-cover"
              style={{
                width: placement.width,
                height: placement.height,
                objectPosition,
              }}
            />
            <div className="space-y-0.5">
              <p className="text-sm font-medium">
                {t(`placements.${placement.key}.title`)}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(`placements.${placement.key}.description`)}
              </p>
            </div>
          </li>
        ))}
    </ul>
  );

  return (
    <div className="border-t bg-muted/30">
      <section className="space-y-3 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-semibold">{t('title')}</h4>
            <p className="text-sm text-muted-foreground">{t('hint')}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={value === null}
            onClick={() => {
              onChange(null);
              setAnnounced(CENTER);
            }}
          >
            {t('reset')}
          </Button>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            ref={frameRef}
            aria-label={t('frameLabel')}
            onKeyDown={nudge}
            className="relative inline-block cursor-crosshair touch-none select-none rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              update(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                update(event);
              }
            }}
            onPointerUp={() => setAnnounced(point)}
          >
            <img
              src={src}
              alt=""
              draggable={false}
              className="block max-h-72 max-w-full rounded-md"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/70 shadow-[0_0_0_2px_rgba(0,0,0,0.4)]"
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
            />
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {t('position', {
            x: Math.round(announced.x * 100),
            y: Math.round(announced.y * 100),
          })}
        </p>
      </section>

      <section className="space-y-3 border-t border-dashed p-3">
        <h4 className="text-sm font-semibold">{t('volunteersHeading')}</h4>
        {renderList('volunteer')}
        <h4 className="text-sm font-semibold">{t('organizersHeading')}</h4>
        {renderList('organizer')}
      </section>
    </div>
  );
}
