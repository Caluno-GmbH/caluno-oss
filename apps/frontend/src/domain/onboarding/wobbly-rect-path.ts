type Point = [number, number];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function periodicNoise(seed: number): (t: number) => number {
  const rand = mulberry32(seed);
  const harmonics = [1, 2, 3].map((freq) => ({
    freq,
    amp: rand() * 0.7 + 0.3,
    phase: rand() * Math.PI * 2,
  }));
  const norm = harmonics.reduce((s, h) => s + h.amp, 0);
  return (t) => {
    let v = 0;
    for (const h of harmonics) {
      v += h.amp * Math.sin(2 * Math.PI * h.freq * t + h.phase);
    }
    return v / norm;
  };
}

type Segment = {
  length: number;
  at: (local: number) => { point: Point; normal: Point };
};

function roundedRectSegments(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): Segment[] {
  const right = x + w;
  const bottom = y + h;
  const edge = (
    from: Point,
    to: Point,
    normal: Point,
    length: number,
  ): Segment => ({
    length,
    at: (t) => ({
      point: [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t],
      normal,
    }),
  });
  const arc = (cx: number, cy: number, a0: number, a1: number): Segment => ({
    length: Math.abs(a1 - a0) * r,
    at: (t) => {
      const a = a0 + (a1 - a0) * t;
      const normal: Point = [Math.cos(a), Math.sin(a)];
      return { point: [cx + r * normal[0], cy + r * normal[1]], normal };
    },
  });
  const sx = w - 2 * r;
  const sy = h - 2 * r;
  const HALF = Math.PI / 2;
  return [
    edge([x + r, y], [right - r, y], [0, -1], sx),
    arc(right - r, y + r, -HALF, 0),
    edge([right, y + r], [right, bottom - r], [1, 0], sy),
    arc(right - r, bottom - r, 0, HALF),
    edge([right - r, bottom], [x + r, bottom], [0, 1], sx),
    arc(x + r, bottom - r, HALF, Math.PI),
    edge([x, bottom - r], [x, y + r], [-1, 0], sy),
    arc(x + r, y + r, Math.PI, Math.PI + HALF),
  ];
}

function closedCatmullRom(points: Point[]): string {
  const n = points.length;
  if (n < 3) return '';
  const p = (i: number): Point => points[((i % n) + n) % n] as Point;
  const f = (v: number) => Math.round(v * 100) / 100;
  let d = `M ${f(p(0)[0])} ${f(p(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    const c1: Point = [
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
    ];
    const c2: Point = [
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
    ];
    d += ` C ${f(c1[0])} ${f(c1[1])}, ${f(c2[0])} ${f(c2[1])}, ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d} Z`;
}

export type WobblyRectOptions = {
  amplitude?: number;
  samples?: number;
  seed?: number;
  inset?: number;
};

export function wobblyRoundedRectPath(
  width: number,
  height: number,
  radius: number,
  options: WobblyRectOptions = {},
): string {
  const amplitude = options.amplitude ?? 1.5;
  const samples = options.samples ?? 44;
  const seed = options.seed ?? 1;
  const inset = options.inset ?? 0;

  const w = width - 2 * inset;
  const h = height - 2 * inset;
  if (w <= 0 || h <= 0) return '';
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));

  const segments = roundedRectSegments(inset, inset, w, h, r);
  const total = segments.reduce((s, seg) => s + seg.length, 0);
  if (total <= 0) return '';

  const noise = periodicNoise(seed);
  const points: Point[] = [];
  let acc = 0;
  for (const seg of segments) {
    const count = Math.max(1, Math.round((samples * seg.length) / total));
    for (let i = 0; i < count; i++) {
      const local = i / count;
      const globalT = (acc + seg.length * local) / total;
      const { point, normal } = seg.at(local);
      const d = amplitude * noise(globalT);
      points.push([point[0] + normal[0] * d, point[1] + normal[1] * d]);
    }
    acc += seg.length;
  }
  return closedCatmullRom(points);
}
