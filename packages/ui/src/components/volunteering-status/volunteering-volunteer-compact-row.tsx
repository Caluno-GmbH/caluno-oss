import type { ReactNode } from 'react';

import { cn } from '../../lib/utils';
import { InfoTooltip } from '../info-tooltip';
import { PersonName } from '../person-name';
import { getVolunteeringStatusPresentation } from './config';
import type {
  ShiftVolunteeringDisplayState,
  ShiftVolunteeringPhase,
} from './types';
import { VolunteeringStatusIcon } from './volunteering-status-icon';

export type VolunteeringVolunteerCompactRowProps = {
  name: string;
  email?: string | null;
  state: ShiftVolunteeringDisplayState;
  phase?: ShiftVolunteeringPhase;
  completedDuration?: string;
  action?: ReactNode;
  /** Localized status; when set the icon explains itself on hover, focus and tap. */
  statusLabel?: string;
  /** Makes the name a button, e.g. to open the volunteer's profile. */
  onNameClick?: () => void;
  className?: string;
};

/** Name + status icon — for shift cards and other dense lists. */
export function VolunteeringVolunteerCompactRow({
  name,
  email,
  state,
  phase,
  completedDuration,
  action,
  statusLabel,
  onNameClick,
  className,
}: VolunteeringVolunteerCompactRowProps) {
  const { label } = getVolunteeringStatusPresentation(state, {
    completedDuration,
    phase,
  });

  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <p className="min-w-0 text-base">
        <PersonName name={name} email={email} onClick={onNameClick} />
      </p>
      {action}
      {action == null && statusLabel != null && (
        <InfoTooltip label={statusLabel} ariaLabel={`${name}: ${statusLabel}`}>
          <VolunteeringStatusIcon
            state={state}
            completedDuration={completedDuration}
            phase={phase}
            size="md"
          />
        </InfoTooltip>
      )}
      {action == null && statusLabel == null && (
        <VolunteeringStatusIcon
          state={state}
          completedDuration={completedDuration}
          phase={phase}
          size="md"
          accessible
          ariaLabel={`${name}: ${label}`}
        />
      )}
    </div>
  );
}
