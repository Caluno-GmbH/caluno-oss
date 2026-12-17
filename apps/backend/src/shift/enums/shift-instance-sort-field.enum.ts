import { registerEnumType } from '@nestjs/graphql';

export enum ShiftInstanceSortField {
  DATE = 'DATE',
  TITLE = 'TITLE',
}

registerEnumType(ShiftInstanceSortField, {
  name: 'ShiftInstanceSortField',
});
