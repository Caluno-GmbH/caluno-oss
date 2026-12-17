import { cn } from '@repo/ui';
import type { ReactNode } from 'react';

export interface AdminPageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** View switcher. Centred between title and actions from `lg` up. */
  tabs?: ReactNode;
  /** Primary actions, right-aligned from `sm` up. */
  actions?: ReactNode;
  /** Second row below the header, e.g. a week selector. */
  children?: ReactNode;
  className?: string;
}

/**
 * Standard page header: title with optional subtitle on the left, optional
 * tabs in the middle, optional actions on the right. Everything stacks on
 * phones (title, tabs, actions).
 */
export function AdminPageHeader({
  title,
  subtitle,
  tabs,
  actions,
  children,
  className,
}: AdminPageHeaderProps) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div
        className={cn(
          'flex flex-col gap-3',
          tabs
            ? 'lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center'
            : 'sm:flex-row sm:items-start sm:justify-between sm:gap-4',
        )}
      >
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {subtitle ? (
            <p className="text-muted-foreground mt-1">{subtitle}</p>
          ) : null}
        </div>
        {tabs ? <div className="flex lg:justify-center">{tabs}</div> : null}
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 lg:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
