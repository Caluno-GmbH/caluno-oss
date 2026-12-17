import {
  AlarmClockCheck,
  Building2,
  CalendarHeart,
  type LucideIcon,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { wobblyRoundedRectPath } from './wobbly-rect-path';

type T = ReturnType<typeof useTranslations<'Onboarding.trial.panel'>>;

const FEATURES: {
  Icon: LucideIcon;
  titleKey: Parameters<T>[0];
  bodyKey: Parameters<T>[0];
}[] = [
  { Icon: CalendarHeart, titleKey: 'feature1Title', bodyKey: 'feature1Body' },
  { Icon: Users, titleKey: 'feature2Title', bodyKey: 'feature2Body' },
  { Icon: AlarmClockCheck, titleKey: 'feature3Title', bodyKey: 'feature3Body' },
  { Icon: Building2, titleKey: 'feature4Title', bodyKey: 'feature4Body' },
];

function WobblyDivider({ seed }: { seed: number }) {
  const W = 400;
  const H = 3;
  const pad = 3;
  const path = wobblyRoundedRectPath(W, H, 1, { amplitude: 2.5, seed });
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`}
      className="w-full overflow-visible"
      style={{ height: H + pad * 2 }}
      aria-hidden
    >
      <path d={path} style={{ fill: 'var(--color-border)' }} />
    </svg>
  );
}

export function Step4Panel() {
  const t = useTranslations('Onboarding.trial.panel');

  return (
    <div className="flex h-full min-h-[560px] flex-col gap-8">
      <div>
        <h2 className="text-3xl font-bold leading-tight tracking-tight text-foreground">
          {t('heading1')} {t('heading2')} {t('heading3')}
        </h2>
        <p className="mt-4 text-base text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="flex flex-col">
        {FEATURES.map(({ Icon, titleKey, bodyKey }, i) => (
          <div key={titleKey}>
            {i > 0 && <WobblyDivider seed={i * 13} />}
            <div className="flex items-center gap-4 py-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
                <Icon
                  className="size-5 text-secondary-foreground"
                  aria-hidden
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {t(titleKey)}
                </p>
                <p className="text-sm text-muted-foreground">{t(bodyKey)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-auto text-base text-muted-foreground leading-relaxed">
        {t('afterStart')}
      </p>
    </div>
  );
}
