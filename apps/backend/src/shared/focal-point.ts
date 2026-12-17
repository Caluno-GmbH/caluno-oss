import { Field, Float, InputType, ObjectType } from '@nestjs/graphql';
import { BadRequestGraphQLError } from '../graphql/errors/bad-request.error';

export interface FocalPoint {
  x: number;
  y: number;
}

@ObjectType('FocalPoint')
export class FocalPointModel implements FocalPoint {
  @Field(() => Float)
  x!: number;

  @Field(() => Float)
  y!: number;
}

// GraphQL inputs are not run through a ValidationPipe, so class-validator
// decorators would be inert here. `resolveFocalPointUpdate` is the
// authoritative bounds check.
@InputType()
export class FocalPointInput implements FocalPoint {
  @Field(() => Float)
  x!: number;

  @Field(() => Float)
  y!: number;
}

const isFraction = (value: number) =>
  Number.isFinite(value) && value >= 0 && value <= 1;

/**
 * `undefined` means "leave the stored point alone". A new or cleared image
 * without a point resets to centre, so a point never outlives its image, and
 * a row that ends up without an image never keeps one.
 *
 * `hadImage` is whether the row already has an image before this write
 * (`false` on create).
 */
export function resolveFocalPointUpdate(
  fileId: string | null | undefined,
  point: FocalPoint | null | undefined,
  hadImage: boolean,
): FocalPoint | null | undefined {
  if (point && (!isFraction(point.x) || !isFraction(point.y))) {
    throw new BadRequestGraphQLError(
      'Focal point coordinates must be between 0 and 1',
    );
  }
  const hasImageAfter = fileId === undefined ? hadImage : fileId !== null;
  if (!hasImageAfter) {
    return point === undefined && fileId === undefined ? undefined : null;
  }
  if (point) {
    return { x: point.x, y: point.y };
  }
  if (point === null) {
    return null;
  }
  return fileId === undefined ? undefined : null;
}
