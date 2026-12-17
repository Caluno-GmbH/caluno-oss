'use client';

import { PlannedAttendanceMode } from '@repo/data';
import {
  Card,
  CardContent,
  FieldLegend,
  FieldSet,
  RadioGroup,
  RadioGroupItem,
  Separator,
  Switch,
} from '@repo/ui';
import {
  CalendarClock,
  Info,
  type LucideIcon,
  ScanQrCode,
  TriangleAlert,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useRef } from 'react';
import { EeClientSlot } from '@/edition/enterprise-client-slot';

interface TimeTrackingChange {
  checkInTimeTrackingEnabled?: boolean;
  plannedAttendanceMode?: PlannedAttendanceMode;
}

interface PlannedAttendanceSettingsCardProps {
  /** Exact time tracking: QR check-in records times. */
  checkInEnabled: boolean;
  /** Simplified time tracking from planning; OFF means it is switched off. */
  mode: PlannedAttendanceMode;
  /** Confirming needs the EE task overview; without it the option is shown disabled. */
  confirmAvailable: boolean;
  canEdit: boolean;
  isSaving?: boolean;
  onChange: (change: TimeTrackingChange) => void;
}

const MODE_OPTIONS = [
  { mode: PlannedAttendanceMode.Confirm, copyKey: 'confirm' },
  { mode: PlannedAttendanceMode.Auto, copyKey: 'auto' },
] as const;

/**
 * How the org unit tracks times: simplified from planning (listed first, it is
 * available to everyone), exactly by QR check-in, or both — then checked-in times win and planned times fill in for
 * everyone else. At least one method stays on.
 */
export function PlannedAttendanceSettingsCard({
  checkInEnabled,
  mode,
  confirmAvailable,
  canEdit,
  isSaving = false,
  onChange,
}: PlannedAttendanceSettingsCardProps) {
  const t = useTranslations('ShiftSettings.plannedAttendance');
  const legendId = useId();
  const idPrefix = useId();
  const simplifiedEnabled = mode !== PlannedAttendanceMode.Off;
  const defaultMode = confirmAvailable
    ? PlannedAttendanceMode.Confirm
    : PlannedAttendanceMode.Auto;
  // Switching off and on again within one edit keeps the last chosen mode.
  const lastMode = useRef(simplifiedEnabled ? mode : defaultMode);
  if (simplifiedEnabled) lastMode.current = mode;

  const locked = !canEdit || isSaving;
  const onlyOneOn = checkInEnabled !== simplifiedEnabled;
  const update = (change: TimeTrackingChange) => {
    if (locked) return;
    onChange(change);
  };

  return (
    <Card>
      <CardContent className="space-y-6 py-4">
        <MethodRow
          id={`${idPrefix}-simplified`}
          icon={CalendarClock}
          title={t('simplified.title')}
          help={t('simplified.help')}
          checked={simplifiedEnabled}
          disabled={locked || (simplifiedEnabled && onlyOneOn)}
          onCheckedChange={(next) =>
            update({
              plannedAttendanceMode: next
                ? lastMode.current
                : PlannedAttendanceMode.Off,
            })
          }
        >
          {simplifiedEnabled && (
            <div className="space-y-4">
              <FieldSet disabled={locked} className="gap-0">
                <FieldLegend variant="label" className="mb-0" id={legendId}>
                  {t('modeLegend')}
                </FieldLegend>
                <RadioGroup
                  value={mode}
                  onValueChange={(next) =>
                    update({
                      plannedAttendanceMode: next as PlannedAttendanceMode,
                    })
                  }
                  disabled={locked}
                  aria-labelledby={legendId}
                  className="mt-3 gap-4"
                >
                  {MODE_OPTIONS.map((option) => {
                    const id = `${idPrefix}-${option.copyKey}`;
                    const disabled =
                      option.mode === PlannedAttendanceMode.Confirm &&
                      !confirmAvailable;
                    return (
                      <div key={option.mode} className="flex items-start gap-3">
                        <RadioGroupItem
                          value={option.mode}
                          id={id}
                          disabled={disabled}
                          aria-describedby={`${id}-help`}
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5">
                          <label
                            htmlFor={id}
                            className={
                              disabled
                                ? 'text-sm font-medium text-muted-foreground'
                                : 'cursor-pointer text-sm font-medium'
                            }
                          >
                            {t(`${option.copyKey}.title`)}
                          </label>
                          <p
                            id={`${id}-help`}
                            className="text-sm text-muted-foreground"
                          >
                            {t(`${option.copyKey}.help`)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </RadioGroup>
              </FieldSet>

              {mode === PlannedAttendanceMode.Auto && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-md border border-alert/40 bg-alert/5 px-3 py-2 text-sm"
                >
                  <TriangleAlert
                    className="mt-0.5 size-4 shrink-0 text-alert"
                    aria-hidden
                  />
                  <p>
                    {t('auto.warning')}{' '}
                    <EeClientSlot ee="planned-attendance-auto-warning" />
                  </p>
                </div>
              )}
            </div>
          )}
        </MethodRow>

        <Separator />

        <MethodRow
          id={`${idPrefix}-exact`}
          icon={ScanQrCode}
          title={t('exact.title')}
          help={t('exact.help')}
          checked={checkInEnabled}
          // The last method on cannot be switched off.
          disabled={locked || (checkInEnabled && onlyOneOn)}
          onCheckedChange={(next) =>
            update({ checkInTimeTrackingEnabled: next })
          }
        >
          {!checkInEnabled && (
            <p className="text-sm text-muted-foreground">
              {t('exact.offHint')}
            </p>
          )}
        </MethodRow>

        <p
          role="status"
          className="flex items-start gap-2 text-sm text-muted-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {onlyOneOn ? t('lastMethodHint') : t('bothHint')}
        </p>
      </CardContent>
    </Card>
  );
}

function MethodRow({
  id,
  icon: Icon,
  title,
  help,
  checked,
  disabled,
  onCheckedChange,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  help: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="flex flex-1 gap-2">
          <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="space-y-1">
            <p id={`${id}-title`} className="font-medium">
              {title}
            </p>
            <p id={`${id}-help`} className="text-sm text-muted-foreground">
              {help}
            </p>
          </div>
        </div>
        <Switch
          checked={checked}
          disabled={disabled}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-help`}
          onCheckedChange={onCheckedChange}
        />
      </div>
      {children ? <div className="sm:pl-7">{children}</div> : null}
    </div>
  );
}
