import type { ReactNode } from 'react';

import { cn } from '../../lib/utils';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../base/accordion';
import type {
  ShiftVolunteeringDisplayState,
  ShiftVolunteeringPhase,
} from './types';
import { VolunteeringVolunteerCompactRow } from './volunteering-volunteer-compact-row';

export type VolunteeringShiftCardVolunteer = {
  id: string;
  name: string;
  email?: string | null;
  state: ShiftVolunteeringDisplayState;
  completedDuration?: string;
  action?: ReactNode;
  statusLabel?: string;
  /** Makes the name a button, e.g. to open the volunteer's profile. */
  onSelect?: () => void;
};

export type VolunteeringShiftCardVolunteersProps = {
  volunteers: VolunteeringShiftCardVolunteer[];
  phase?: ShiftVolunteeringPhase;
  /** e.g. "Invited" */
  sectionLabel: string;
  emptyMessage?: string;
  className?: string;
  /** Controlled open state; uncontrolled when omitted. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const SECTION_VALUE = 'volunteers';

/** Collapsible invited list for shift calendar cards. */
export function VolunteeringShiftCardVolunteers({
  volunteers,
  phase,
  sectionLabel,
  emptyMessage,
  className,
  open,
  onOpenChange,
}: VolunteeringShiftCardVolunteersProps) {
  if (volunteers.length === 0) {
    return emptyMessage ? (
      <p className={cn('text-sm italic text-muted-foreground', className)}>
        {emptyMessage}
      </p>
    ) : null;
  }

  return (
    <Accordion
      type="single"
      collapsible
      className={className}
      {...(open === undefined ? {} : { value: open ? SECTION_VALUE : '' })}
      onValueChange={(value) => onOpenChange?.(value === SECTION_VALUE)}
    >
      <AccordionItem value={SECTION_VALUE} className="border-0">
        <AccordionTrigger className="flex-row-reverse items-center justify-end gap-1 py-1 text-base font-bold hover:no-underline">
          <span className="min-w-0 hyphens-auto break-words">
            {sectionLabel}
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-2">
          <div className="flex flex-col gap-2">
            {volunteers.map((volunteer) => (
              <VolunteeringVolunteerCompactRow
                key={volunteer.id}
                name={volunteer.name}
                email={volunteer.email}
                state={volunteer.state}
                phase={phase}
                completedDuration={volunteer.completedDuration}
                action={volunteer.action}
                statusLabel={volunteer.statusLabel}
                onNameClick={volunteer.onSelect}
              />
            ))}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
