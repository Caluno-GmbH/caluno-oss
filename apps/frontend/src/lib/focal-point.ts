import z from 'zod';

export interface FocalPoint {
  x: number;
  y: number;
}

export const focalPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export const CENTER: FocalPoint = { x: 0.5, y: 0.5 };

// Non-finite input (NaN from a 0/0 division) falls back to the centre.
const clamp = (value: number) =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;

export function clampFocalPoint(point: FocalPoint): FocalPoint {
  return { x: clamp(point.x), y: clamp(point.y) };
}

/** Keyboard nudge size as a fraction of the image. */
export const KEY_STEP = 0.05;
/** Shift+arrow nudge size. */
export const COARSE_KEY_STEP = 0.25;

const ARROW_DIRECTIONS: Record<string, FocalPoint> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

// Repeated 0.05 steps accumulate float noise (0.55000000000000004); keep
// stored points to three decimals.
const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Moves a point by one arrow key press (a coarse step with `coarse`);
 * `null` for any other key.
 */
export function nudgeFocalPoint(
  point: FocalPoint | null | undefined,
  key: string,
  coarse = false,
): FocalPoint | null {
  const direction = ARROW_DIRECTIONS[key];
  if (!direction) {
    return null;
  }
  const step = coarse ? COARSE_KEY_STEP : KEY_STEP;
  const from = point ?? CENTER;
  const next = clampFocalPoint({
    x: from.x + direction.x * step,
    y: from.y + direction.y * step,
  });
  return { x: round(next.x), y: round(next.y) };
}

/** Maps a pointer position inside `rect` to a focal point; `null` for an empty rect. */
export function focalPointFromPointer(
  pointer: { clientX: number; clientY: number },
  rect: { left: number; top: number; width: number; height: number },
): FocalPoint | null {
  if (rect.width === 0 || rect.height === 0) {
    return null;
  }
  const next = clampFocalPoint({
    x: (pointer.clientX - rect.left) / rect.width,
    y: (pointer.clientY - rect.top) / rect.height,
  });
  return { x: round(next.x), y: round(next.y) };
}

export function toObjectPosition(point?: FocalPoint | null): string {
  const { x, y } = clampFocalPoint(point ?? CENTER);
  return `${Math.round(x * 100)}% ${Math.round(y * 100)}%`;
}

export function pickFocalPoint(
  point?: { x: number; y: number } | null,
): FocalPoint | null {
  return point ? { x: point.x, y: point.y } : null;
}
