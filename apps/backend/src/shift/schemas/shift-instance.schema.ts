import {
  boolean,
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from '../../auth/schemas/auth.schema';
import { idColumn, timestampColumns } from '../../database/database-columns';
import {
  ReimbursementTypeKey,
  reimbursementTypeKeyEnum,
} from '../../shared/reimbursement-type-key';
import { shifts } from './shift.schema';

export const shiftInstances = snakeCase.table(
  'shift_instances',
  {
    ...idColumn,
    masterId: uuid('master_id')
      .references(() => shifts.id, { onDelete: 'cascade' })
      .notNull(),
    actualStartsAt: timestamp('actual_starts_at').notNull(),
    actualEndsAt: timestamp('actual_ends_at').notNull(),
    overrideTitle: text('override_title'),
    overrideInstructions: text('override_instructions'),
    overrideLocation: text('override_location'),
    overrideMaxVolunteers: integer('override_max_volunteers'),
    overrideMinVolunteers: integer('override_min_volunteers'),
    overrideReimbursementTypeKey: reimbursementTypeKeyEnum(
      'override_reimbursement_type_key',
    ).$type<ReimbursementTypeKey>(),
    overrideJoinRequiresApproval: boolean('override_join_requires_approval'),
    isException: boolean('is_exception').notNull().default(false),
    isCancelled: boolean('is_cancelled').notNull().default(false),
    cancelledBySync: boolean('cancelled_by_sync').notNull().default(false),
    occurrenceIndex: integer('occurrence_index').notNull(),
    // Set once planned attendance was turned into time entries (automatic run
    // or confirmation). Volunteers joining later are compared against it.
    plannedAttendanceAppliedAt: timestamp('planned_attendance_applied_at'),
    plannedAttendanceAppliedById: text(
      'planned_attendance_applied_by_id',
    ).references(() => users.id, { onDelete: 'set null' }),
    // Keeps an open confirm task alive when the unit switches from CONFIRM to
    // AUTO: the occurrence finished under CONFIRM, so a coordinator still
    // confirms it instead of the automatic job recording past times.
    plannedAttendanceConfirmRequired: boolean(
      'planned_attendance_confirm_required',
    )
      .notNull()
      .default(false),
    ...timestampColumns,
  },
  (table) => [
    index('idx_si_master_id').on(table.masterId),
    index('idx_si_actual_starts_at').on(table.actualStartsAt),
    index('idx_si_actual_ends_at').on(table.actualEndsAt),
    index('idx_si_active_range').on(table.actualStartsAt, table.actualEndsAt),
    index('idx_si_is_exception').on(table.isException),
    index('idx_si_is_cancelled').on(table.isCancelled),
    index('idx_si_planned_attendance_applied_by_id').on(
      table.plannedAttendanceAppliedById,
    ),
  ],
);

export type ShiftInstanceEntity = typeof shiftInstances.$inferSelect;
