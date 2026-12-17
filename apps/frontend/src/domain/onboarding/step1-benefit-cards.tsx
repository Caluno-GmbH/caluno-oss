'use client';

import {
  AlarmClockCheck,
  Building2,
  CalendarHeart,
  HandCoins,
  type LucideIcon,
  Ticket,
  Users,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { OnboardingBenefitCard } from './onboarding-benefit-card';
import { useSpotlightCycle } from './use-spotlight-cycle';

const GENTLE = { duration: 0.25, ease: [0.4, 0, 0.2, 1] } as const;

type Benefit = { Icon: LucideIcon; title: string; subtitle: string };

export function Step1BenefitCards() {
  const t = useTranslations('Onboarding.step1');
  const tc = useTranslations('Onboarding.step1.cards');

  const cards: Benefit[] = [
    { Icon: Users, title: tc('inviteTitle'), subtitle: tc('inviteHint') },
    { Icon: Ticket, title: tc('events'), subtitle: tc('eventsHint') },
    {
      Icon: AlarmClockCheck,
      title: tc('contribution'),
      subtitle: tc('contributionHint'),
    },
    { Icon: Building2, title: tc('projects'), subtitle: tc('projectsHint') },
    {
      Icon: CalendarHeart,
      title: tc('appointments'),
      subtitle: tc('appointmentsHint'),
    },
    {
      Icon: HandCoins,
      title: tc('reimbursements'),
      subtitle: tc('reimbursementsHint'),
    },
  ];

  const reduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { active, select } = useSpotlightCycle(cards.length, {
    paused: hovered || focused,
  });

  const columns = [
    [0, 2, 4],
    [1, 3, 5],
  ];

  return (
    <div className="flex flex-col">
      <h2 className="text-3xl font-bold leading-tight tracking-tight text-foreground">
        {t.rich('headline', {
          circle: (chunks) => (
            <span className="relative isolate inline-block whitespace-nowrap">
              {chunks}
              {/* biome-ignore lint/performance/noImgElement: decorative static scribble */}
              <img
                src="/illustrations/onboarding/headline-scribble.svg"
                alt=""
                aria-hidden
                className="-z-10 -inset-x-2 -bottom-1 pointer-events-none absolute w-[calc(100%+1rem)] max-w-none"
              />
            </span>
          ),
        })}
      </h2>

      <p className="mt-2 text-xl text-muted-foreground">{t('subtitle')}</p>

      <motion.p
        layout={reduceMotion ? false : 'position'}
        transition={{ layout: GENTLE }}
        className="mt-3 text-sm text-muted-foreground"
      >
        {t('footnote')}
      </motion.p>

      {/** biome-ignore lint/a11y/noStaticElementInteractions: hover only pauses the auto-cycle, a non-essential enhancement */}
      <div
        className="mt-8 grid grid-cols-2 gap-6"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setFocused(false);
        }}
      >
        {columns.map((indices) => (
          <div key={indices.join('-')} className="flex min-w-0 flex-col gap-6">
            {indices.map((i) => {
              const card = cards[i];
              if (!card) return null;
              return (
                <OnboardingBenefitCard
                  key={card.title}
                  Icon={card.Icon}
                  title={card.title}
                  subtitle={card.subtitle}
                  open={i === active}
                  seed={i + 1}
                  onSelect={() => select(i)}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
