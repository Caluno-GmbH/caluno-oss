import { BadRequestGraphQLError } from '../graphql/errors/bad-request.error';
import { resolveFocalPointUpdate } from './focal-point';

describe('resolveFocalPointUpdate', () => {
  it('stores a given point', () => {
    expect(
      resolveFocalPointUpdate('file-1', { x: 0.2, y: 0.3 }, false),
    ).toEqual({
      x: 0.2,
      y: 0.3,
    });
  });

  it('resets to centre when a new image arrives without a point', () => {
    expect(resolveFocalPointUpdate('file-1', undefined, false)).toBeNull();
  });

  it('resets when the image is cleared', () => {
    expect(resolveFocalPointUpdate(null, undefined, true)).toBeNull();
  });

  it('leaves the point unchanged when neither image nor point is sent', () => {
    expect(resolveFocalPointUpdate(undefined, undefined, true)).toBeUndefined();
  });

  it('clears an explicit null point', () => {
    expect(resolveFocalPointUpdate(undefined, null, true)).toBeNull();
  });

  it('accepts the edges of the image', () => {
    expect(resolveFocalPointUpdate(undefined, { x: 0, y: 1 }, true)).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('drops a point sent for a row that has no image', () => {
    expect(
      resolveFocalPointUpdate(undefined, { x: 0.2, y: 0.3 }, false),
    ).toBeNull();
    expect(resolveFocalPointUpdate(null, { x: 0.2, y: 0.3 }, true)).toBeNull();
    expect(resolveFocalPointUpdate(null, { x: 0.2, y: 0.3 }, false)).toBeNull();
  });

  it('leaves an image-less row alone when nothing is sent', () => {
    expect(
      resolveFocalPointUpdate(undefined, undefined, false),
    ).toBeUndefined();
  });

  it('still rejects out-of-range points on a row without an image', () => {
    expect(() =>
      resolveFocalPointUpdate(undefined, { x: 2, y: 0.5 }, false),
    ).toThrow(BadRequestGraphQLError);
  });

  it.each([
    { x: 1.5, y: 0.5 },
    { x: 0.5, y: -0.1 },
    { x: Number.NaN, y: 0.5 },
  ])('rejects %p', (point) => {
    expect(() => resolveFocalPointUpdate(undefined, point, true)).toThrow(
      BadRequestGraphQLError,
    );
  });
});
