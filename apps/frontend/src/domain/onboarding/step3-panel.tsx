'use client';

import { useTranslations } from 'next-intl';
import { wobblyRoundedRectPath } from './wobbly-rect-path';

interface PhotoCardProps {
  src: string;
  /** Reference dimensions — used for path generation and SVG viewBox only, not for CSS size. */
  refW: number;
  refH: number;
  borderColor: string;
  strokeWidth?: number;
  seed: number;
  /** Must include an absolute position (`absolute left-* top-*`), rotation, AND a width (`w-[X%]`). */
  className?: string;
}

function PhotoCard({
  src,
  refW,
  refH,
  borderColor,
  strokeWidth = 14,
  seed,
  className,
}: PhotoCardProps) {
  const path = wobblyRoundedRectPath(refW, refH, 28, {
    amplitude: strokeWidth / 2,
    seed,
  });
  const half = strokeWidth / 2;
  const clipId = `wclip-${seed}`;

  return (
    <div className={className} style={{ aspectRatio: `${refW} / ${refH}` }}>
      <svg
        className="absolute inset-0 size-full"
        viewBox={`${-half} ${-half} ${refW + strokeWidth} ${refH + strokeWidth}`}
        aria-hidden
      >
        <defs>
          <clipPath id={clipId}>
            <path d={path} />
          </clipPath>
        </defs>

        <image
          href={src}
          x={0}
          y={0}
          width={refW}
          height={refH}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
        />

        <path
          d={path}
          fill="none"
          style={{ stroke: borderColor }}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function Step3Panel() {
  const t = useTranslations('Onboarding.trial.panel');

  return (
    <div className="relative h-full min-h-[560px] w-full overflow-hidden rounded-2xl">
      <PhotoCard
        src="/onboarding/volunteer-1.jpg"
        refW={243}
        refH={234}
        borderColor="var(--color-chart-3)"
        seed={11}
        className="absolute left-[11%] top-[1%] w-[42%] rotate-[-3deg]"
      />

      <PhotoCard
        src="/onboarding/volunteer-2.jpg"
        refW={169}
        refH={158}
        borderColor="var(--color-chart-1)"
        seed={22}
        className="absolute left-[60%] top-[7%] w-[29%] rotate-[15deg]"
      />

      <PhotoCard
        src="/onboarding/volunteer-3.jpg"
        refW={418}
        refH={300}
        borderColor="var(--color-primary)"
        seed={33}
        className="absolute left-[19%] bottom-[4%] w-[68%] rotate-[-8deg]"
      />

      {/* biome-ignore lint/performance/noImgElement: decorative SVG accent, no layout shift concern */}
      <img
        src="/onboarding/step3-accent-3.svg"
        aria-hidden
        alt=""
        className="absolute left-[36%] top-[3%] z-10 w-24"
      />

      <div className="absolute left-[24%] top-[79%] z-10 flex flex-col items-center">
        {/* biome-ignore lint/performance/noImgElement: decorative SVG accent, no layout shift concern */}
        <img
          src="/onboarding/step3-accent-1.svg"
          aria-hidden
          alt=""
          className="w-16"
        />
        {/* biome-ignore lint/performance/noImgElement: decorative SVG accent, no layout shift concern */}
        <img
          src="/onboarding/step3-accent-2.svg"
          aria-hidden
          alt=""
          className="-mt-3 w-14"
        />
      </div>

      <div className="absolute left-[6%] top-[42%] z-20">
        <p
          className="whitespace-nowrap font-black leading-none tracking-tight text-foreground"
          style={{ fontSize: 'clamp(1.75rem, 3vw, 4rem)' }}
        >
          {t('tagline1')} {t('tagline2')}
        </p>
      </div>
    </div>
  );
}
