import type {
  CustomPressTestConfig,
  FillPattern,
  LinePath,
  PlotElement,
  PlotSettings,
  Point,
  ShapeType,
  StripParams,
} from '../types/plotter';

export const parseNum = (v: string | number | undefined | null): number => {
  if (v === '' || v === undefined || v === null) return NaN;
  const n = typeof v === 'number' ? v : Number(v);
  return n;
};

export const nv = (v: string | number | undefined | null, fallback: number): number => {
  const n = parseNum(v);
  return Number.isNaN(n) ? fallback : n;
};

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

export const getBedSize = (settings: PlotSettings): [number, number] => [
  Math.min(256, parseNum(settings.bw) || 256),
  Math.min(256, parseNum(settings.bh) || 256),
];

export const getPaperCenter = (settings: PlotSettings): Point => [
  (parseNum(settings.px) || 0) + (parseNum(settings.pw) || 0) / 2,
  (parseNum(settings.py) || 0) + (parseNum(settings.ph) || 0) / 2,
];

export const getPenWidth = (el: PlotElement, settings: PlotSettings): number =>
  Math.max(0.1, nv(el.pen, parseNum(settings.pen) || 0.5));

export const isClosed = (l: Point[]): boolean =>
  l.length > 3 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) <= 0.5;

export const isInside = ([x, y]: Point, loop: Point[]): boolean => {
  let inside = false;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) {
      inside = !inside;
    }
  }
  return inside;
};

export function retracePolyline(pts: Point[], repeats: number): Point[] {
  const n = Math.max(1, Math.round(repeats));
  if (n <= 1 || pts.length < 2) return pts;
  const out: Point[] = pts.slice();
  for (let p = 1; p < n; p++) {
    if (p % 2 === 1) {
      for (let i = pts.length - 2; i >= 0; i--) {
        out.push(pts[i]);
      }
    } else {
      for (let i = 1; i < pts.length; i++) {
        out.push(pts[i]);
      }
    }
  }
  return out;
}

export function rdp(line: Point[], epsilon: number): Point[] {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, line.length - 1]];

  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = line[a];
    const dx = line[b][0] - ax;
    const dy = line[b][1] - ay;
    const norm = Math.hypot(dx, dy);
    let maxDist = 0;
    let idx = a;

    for (let i = a + 1; i < b; i++) {
      const d = norm
        ? Math.abs(dy * (line[i][0] - ax) - dx * (line[i][1] - ay)) / norm
        : Math.hypot(line[i][0] - ax, line[i][1] - ay);
      if (d > maxDist) {
        maxDist = d;
        idx = i;
      }
    }

    if (maxDist > epsilon) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }

  const out: Point[] = [];
  for (let i = 0; i < line.length; i++) {
    if (keep[i]) out.push(line[i]);
  }
  return out;
}

/** Marching squares contour tracer with vertex smoothing. */
export function march(
  W: number,
  H: number,
  on: (i: number, j: number) => boolean
): Point[][] {
  const adj = new Map<string, { p: Point; n: string[] }>();
  const keyOf = (x: number, y: number): string => `${x},${y}`;

  const link = (a: Point, b: Point) => {
    const p = keyOf(a[0], a[1]);
    const q = keyOf(b[0], b[1]);
    let nodeA = adj.get(p);
    if (!nodeA) {
      nodeA = { p: a, n: [] };
      adj.set(p, nodeA);
    }
    nodeA.n.push(q);

    let nodeB = adj.get(q);
    if (!nodeB) {
      nodeB = { p: b, n: [] };
      adj.set(q, nodeB);
    }
    nodeB.n.push(p);
  };

  const T: Record<number, string> = {
    1: 'LB',
    2: 'BR',
    3: 'LR',
    4: 'TR',
    5: 'TRLB',
    6: 'TB',
    7: 'LT',
    8: 'LT',
    9: 'TB',
    10: 'LTBR',
    11: 'TR',
    12: 'LR',
    13: 'BR',
    14: 'LB',
  };

  const sample = (i: number, j: number): number =>
    i >= 0 && j >= 0 && i < W && j < H && on(i, j) ? 1 : 0;

  for (let j = -1; j < H; j++) {
    for (let i = -1; i < W; i++) {
      const code =
        sample(i, j) * 8 +
        sample(i + 1, j) * 4 +
        sample(i + 1, j + 1) * 2 +
        sample(i, j + 1);
      const s = T[code];
      if (!s) continue;
      for (let n = 0; n < s.length; n += 2) {
        const edge = (ch: string): Point => {
          if (ch === 'T') return [i + 0.5, j];
          if (ch === 'B') return [i + 0.5, j + 1];
          if (ch === 'L') return [i, j + 0.5];
          return [i + 1, j + 0.5];
        };
        link(edge(s[n]), edge(s[n + 1]));
      }
    }
  }

  const out: Point[][] = [];
  for (const [k, v] of adj) {
    if (!v.n.length) continue;
    const chain: Point[] = [v.p];
    let cur = k;
    while (true) {
      const node = adj.get(cur);
      if (!node || !node.n.length) break;
      const nx = node.n.pop()!;
      const o = adj.get(nx);
      if (!o) break;
      const backIdx = o.n.indexOf(cur);
      if (backIdx >= 0) o.n.splice(backIdx, 1);
      chain.push(o.p);
      cur = nx;
    }
    if (chain.length < 8) continue;
    const smooth: Point[] = new Array(chain.length);
    for (let i = 0; i < chain.length; i++) {
      const q = chain[i];
      const a = chain[i - 1] || q;
      const b = chain[i + 1] || q;
      smooth[i] = [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
    }
    out.push(smooth);
  }

  return out;
}

export function normalizeLines(
  lines: Point[][],
  box?: [number, number, number, number]
): { base: Point[][]; h: number } {
  let a = 1e12;
  let b = -1e12;
  let c = 1e12;
  let d = -1e12;
  if (box) {
    [a, b, c, d] = box;
  } else {
    for (const l of lines) {
      for (const [x, y] of l) {
        if (x < a) a = x;
        if (x > b) b = x;
        if (y < c) c = y;
        if (y > d) d = y;
      }
    }
  }
  const k = 1 / (b - a || 1);
  const h = (d - c) * k;
  const base = lines.map((l) =>
    l.map(([x, y]): Point => [(x - a) * k - 0.5, h / 2 - (y - c) * k])
  );
  return { base, h };
}

export function hatchLoops(
  loops: Point[][],
  gap: number,
  ang: number,
  inset: number,
  pat: FillPattern
): Point[][] {
  const rad = (ang * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const back = ([x, y]: Point): Point => [x * c - y * s, x * s + y * c];

  const edges: Array<[Point, Point]> = [];
  const out: Point[][] = [];
  let lo = 1e9;
  let hi = -1e9;

  for (const l of loops) {
    if (!isClosed(l)) continue;
    const rotated = l.map(([x, y]): Point => [x * c + y * s, y * c - x * s]);
    for (let i = 0; i < rotated.length; i++) {
      const q = rotated[i];
      edges.push([q, rotated[(i + 1) % rotated.length]]);
      if (q[1] < lo) lo = q[1];
      if (q[1] > hi) hi = q[1];
    }
  }

  let row = 0;
  let open: Point[][] = [];
  const step = Math.max(0.15, gap);

  for (let y = lo + Math.max(inset, step / 2); y < hi; y += step, row++) {
    const xs: number[] = [];
    for (let i = 0; i < edges.length; i++) {
      const [a, b] = edges[i];
      if ((a[1] > y) !== (b[1] > y)) {
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((u, v) => u - v);

    const next: Point[][] = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = xs[i] + inset;
      const b = xs[i + 1] - inset;
      if (b - a < 0.2) continue;
      let seg: Point[] = [
        [a, y],
        [b, y],
      ];
      if (pat === 'wave') {
        const n = Math.ceil((b - a) / 0.5);
        seg = [];
        for (let j = 0; j <= n; j++) {
          const x = a + ((b - a) * j) / n;
          seg.push([x, y + Math.sin(x * 1.6) * step * 0.35]);
        }
      }
      if (row % 2) seg.reverse();
      if (pat === 'zig') {
        const j = open.findIndex((z) => Math.abs(z[z.length - 1][0] - seg[0][0]) < step * 2);
        if (j >= 0) {
          const z = open.splice(j, 1)[0];
          z.push(...seg);
          next.push(z);
          continue;
        }
      }
      out.push(seg);
      next.push(seg);
    }
    open = next;
  }

  return out.map((l) => l.map(back));
}

export function shiftLine(l: Point[], d: number): Point[] {
  const closed = isClosed(l);
  const n = l.length;
  return l.map((q, i) => {
    const a = l[i ? i - 1 : closed ? n - 2 : 0];
    const b = l[i < n - 1 ? i + 1 : closed ? 1 : n - 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [q[0] - (dy / m) * d, q[1] + (dx / m) * d];
  });
}

export function overlapLine(l: Point[], len: number): Point[] {
  if (!(len > 0) || !isClosed(l)) return l;
  const r = l.slice();
  let rem = len;
  for (let i = 1; i < l.length && rem > 0; i++) {
    const a = l[i - 1];
    const b = l[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = Math.min(1, rem / (d || 1));
    r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    rem -= d;
  }
  return r;
}

export function computeLocalPaths(el: PlotElement, settings: PlotSettings): LinePath[] {
  if (el.c) return el.c;

  const rad = (el.rot * Math.PI) / 180;
  const cs = Math.cos(rad) * el.w;
  const sn = Math.sin(rad) * el.w;

  const transformed: LinePath[] = el.base.map((l, i) => {
    const pts: LinePath = l.map(([x, y]): Point => [x * el.m * cs - y * sn, x * el.m * sn + y * cs]);
    pts.wt = el.wts ? el.wts[i] : el.tone ? el.tone[i] : el.wt || 2;
    if (el.prT && el.prT[i] !== undefined) pts.prT = el.prT[i];
    return pts;
  });

  const pen = getPenWidth(el, settings);
  const lapPct = clamp(nv(settings.lap, 15), 0, 60);
  const gap = Math.max(0.15, nv(el.gap, 0) || pen * (1 - lapPct / 100));
  const ins = nv(el.ins, pen / 2);
  const pat: FillPattern = el.pat || 'lines';
  const ang = nv(el.an, 0);

  const src = el.wts ? transformed.filter((l) => l.wt === 3) : transformed;
  const loops = src.filter(isClosed);

  const out: LinePath[] = src.map((l, i) => {
    const extended: LinePath = overlapLine(l, nv(el.ov, 0));
    extended.wt = l.wt;
    extended.k = 'b';
    extended.bi = i + 1;
    extended.inner =
      isClosed(l) && loops.filter((m) => m !== l && isInside(l[0], m)).length % 2 === 1;
    return extended;
  });

  if (el.fill) {
    const passes: Array<[number, number]> = el.wts
      ? [
          [3, 1],
          [2, 1.5],
          [1, 2.0],
        ]
      : [[0, 1]];
    for (const [w, k] of passes) {
      const subset = w ? transformed.filter((l) => l.wt === w) : transformed;
      const closedLoops = subset.filter(isClosed);
      const isFilledPoint = (pt: Point): boolean => {
        if (!closedLoops.length) return false;
        let inside = false;
        for (const m of closedLoops) {
          if (isInside(pt, m)) inside = !inside;
        }
        return inside;
      };
      const angles = pat === 'cross' ? [ang, ang + 90] : [ang];
      for (const a of angles) {
        const rawHatch = hatchLoops(subset, gap * k, a, ins, pat);
        const maxLinkDist = Math.max(1.0, gap * k * 2.5);
        let activeChain: Point[] | null = null;
        for (const h of rawHatch) {
          if (!h.length) continue;
          if (activeChain && pat !== 'zig') {
            const prevEnd = activeChain[activeChain.length - 1];
            const dist = Math.hypot(h[0][0] - prevEnd[0], h[0][1] - prevEnd[1]);
            const mid: Point = [(prevEnd[0] + h[0][0]) / 2, (prevEnd[1] + h[0][1]) / 2];
            if (dist <= maxLinkDist && isFilledPoint(mid)) {
              activeChain.push(...h);
              continue;
            }
          }
          const hp: LinePath = h.slice();
          hp.wt = w || el.wt || 2;
          hp.k = 'f';
          out.push(hp);
          activeChain = hp;
        }
      }
    }
  }

  let hw = 0;
  let hh = 0;
  for (const l of transformed) {
    for (const q of l) {
      if (Math.abs(q[0]) > hw) hw = Math.abs(q[0]);
      if (Math.abs(q[1]) > hh) hh = Math.abs(q[1]);
    }
  }
  el.hw = hw;
  el.hh = hh;
  el.c = out;
  return out;
}

const arabicDigits = '٠١٢٣٤٥٦٧٨٩';

export function computeElementGroups(
  el: PlotElement,
  settings: PlotSettings
): { main: LinePath[][]; reps: LinePath[][] } {
  const main: LinePath[][] = [];
  const reps: LinePath[][] = [];
  const all = computeLocalPaths(el, settings);
  const dbl = parseNum(settings.dbl);
  const tipVal = parseNum(settings.tip);
  const pen = getPenWidth(el, settings);

  const pressKeys: Array<'pl' | 'press' | 'phv'> = ['pl', 'press', 'phv'];

  const mk = (l: LinePath, d = 0, off = 0): LinePath => {
    const isBorder = l.k === 'b';
    const wt = clamp((l.wt || 2) - 1, 0, 2);
    const plVal = el.pls ? el.pls[0] : parseNum(settings.pl);
    const phvVal = el.pls ? el.pls[2] : parseNum(settings.phv);
    const hasContinuousTone =
      l.prT !== undefined &&
      !Number.isNaN(plVal) &&
      !Number.isNaN(phvVal) &&
      (isBorder ? el.bpr === undefined : el.fpr === undefined);
    let pr = hasContinuousTone
      ? plVal + (phvVal - plVal) * clamp(l.prT!, 0, 1)
      : nv(
          isBorder ? el.bpr : el.fpr,
          el.pls ? el.pls[wt] : parseNum(settings[pressKeys[wt]])
        );
    const maxSafe = Number.isNaN(tipVal) ? 6 : tipVal - 0.5;
    pr = Math.max(0, Math.min(pr, 6, maxSafe || 6));
    const basePts = off ? shiftLine(l, off) : l;
    const translated: LinePath = basePts.map(([x, y]): Point => [x + el.x + d, y + el.y + d]);
    translated.pr = pr;
    translated.prT = l.prT;
    translated.v = isBorder && el.bv && el.bv > 0 ? Math.min(el.bv, 150) : el.v;
    translated.wt = l.wt;
    translated.pen = pen;
    translated.k = l.k;
    translated.bi = l.bi;
    return translated;
  };

  const draws = (l: LinePath): LinePath[] => {
    const list = [mk(l)];
    const isHeavyTone = el.wts && l.wt === 3;
    const isBlackCoreGray = el.tone && !el.strip && (l.prT !== undefined ? l.prT >= 0.99 : l.wt === 3);
    if ((isHeavyTone || isBlackCoreGray) && dbl > 0) {
      list.push(mk(l, dbl));
    }
    return list;
  };

  const borders = el.ob === false ? [] : all.filter((l) => l.k === 'b');
  const fills = all.filter((l) => l.k === 'f');
  const bs = borders.flatMap(draws);
  const fs = fills.flatMap(draws);

  const ids: string[] =
    String(el.bn || '')
      .replace(/[٠-٩]/g, (ch) => String(arabicDigits.indexOf(ch)))
      .match(/\d+/g) || [];
  const bsel = el.bsel || 'all';
  const repeatedBorders = borders.filter(
    (l) =>
      bsel === 'all' ||
      (bsel === 'outer' && !l.inner) ||
      (bsel === 'inner' && l.inner) ||
      (bsel === 'heavy' && l.wt === 3) ||
      (bsel === 'custom' && ids.includes(String(l.bi)))
  );

  const passes = Math.max(1, el.passes || 1);
  const bp = Math.min(10, nv(el.bp, 1));
  const bo = nv(el.bo, 0);

  for (let n = 0; n < passes; n++) {
    const order =
      el.seq === 'bf' ? [bs, fs] : el.seq === 'fb' ? [fs, bs] : [bs.concat(fs)];
    for (const g of order) main.push(g);
    for (let k = 1; k < bp; k++) {
      reps.push(repeatedBorders.map((l) => mk(l, 0, bo * Math.ceil(k / 2) * (k % 2 ? 1 : -1))));
    }
  }

  return { main, reps };
}

/** Nearest-neighbor path optimizer to minimize pen-up travel distance. */
export function optimizePaths(elements: PlotElement[], settings: PlotSettings): LinePath[] {
  const out: LinePath[] = [];
  const later: LinePath[][] = [];
  let cursor: Point = [0, 0];

  const nn = (group: LinePath[]) => {
    const pool: LinePath[] = group.map((l) => {
      const copy: LinePath = l.slice();
      copy.pr = l.pr;
      copy.prT = l.prT;
      copy.v = l.v;
      copy.wt = l.wt;
      copy.pen = l.pen;
      return copy;
    });

    while (pool.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      let reverse = false;

      if (pool.length < 9000) {
        for (let i = 0; i < pool.length; i++) {
          const path = pool[i];
          const first = path[0];
          const last = path[path.length - 1];
          const d0 = (first[0] - cursor[0]) ** 2 + (first[1] - cursor[1]) ** 2;
          if (d0 < bestDist) {
            bestDist = d0;
            bestIdx = i;
            reverse = false;
          }
          const d1 = (last[0] - cursor[0]) ** 2 + (last[1] - cursor[1]) ** 2;
          if (d1 < bestDist) {
            bestDist = d1;
            bestIdx = i;
            reverse = true;
          }
        }
      }

      const chosen = pool[bestIdx];
      pool[bestIdx] = pool[pool.length - 1];
      pool.pop();
      if (reverse) chosen.reverse();
      out.push(chosen);
      cursor = chosen[chosen.length - 1];
    }
  };

  for (const el of elements) {
    if (el.hide) continue;
    const g = computeElementGroups(el, settings);
    for (const group of g.main) nn(group);
    if (el.bw === 'end') {
      later.push(...g.reps);
    } else {
      for (const group of g.reps) nn(group);
    }
  }

  for (const group of later) nn(group);
  return out;
}

export function computeDrawingStats(
  elements: PlotElement[],
  settings: PlotSettings
): { drawLenMm: number; strokeCount: number; estMinutes: number } {
  let drawLenMm = 0;
  let strokeCount = 0;

  for (const el of elements) {
    if (el.hide) continue;
    const g = computeElementGroups(el, settings);
    for (const group of g.main.concat(g.reps)) {
      for (const l of group) {
        strokeCount++;
        for (let i = 1; i < l.length; i++) {
          drawLenMm += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
        }
      }
    }
  }

  const vd = parseNum(settings.vd) || 50;
  const estMinutes = drawLenMm > 0 ? Math.ceil((drawLenMm / vd / 60) * 1.3) : 0;
  return { drawLenMm, strokeCount, estMinutes };
}

export function buildShapeLines(
  type: ShapeType,
  w: number,
  h: number,
  r: number,
  n: number,
  d: number
): Point[][] {
  const out: Point[][] = [];
  const ring = (fn: (a: number) => Point, steps: number) => {
    const l: Point[] = [];
    for (let i = 0; i <= steps; i++) l.push(fn((i / steps) * 2 * Math.PI));
    out.push(l);
  };
  const roundedBox = (bw: number, bh: number, br: number) => {
    const rad = Math.max(0, Math.min(br, bw / 2, bh / 2));
    const l: Point[] = [];
    const corners: Array<[number, number, number]> = [
      [1, 1, 0],
      [-1, 1, 90],
      [-1, -1, 180],
      [1, -1, 270],
    ];
    for (const [sx, sy, a] of corners) {
      for (let i = 0; i <= 12; i++) {
        const q = ((a + i * 7.5) * Math.PI) / 180;
        l.push([sx * (bw / 2 - rad) + rad * Math.cos(q), sy * (bh / 2 - rad) + rad * Math.sin(q)]);
      }
    }
    l.push(l[0]);
    out.push(l);
  };

  const count = Math.max(2, Math.min(60, n | 0));
  if (type === 'frame') {
    roundedBox(w, h, r);
    if (d > 0 && w - 2 * d > 1 && h - 2 * d > 1) {
      roundedBox(w - 2 * d, h - 2 * d, r - d);
    }
  } else if (type === 'oval') {
    ring((a) => [(w / 2) * Math.cos(a), (h / 2) * Math.sin(a)], 180);
  } else if (type === 'poly' || type === 'star') {
    const N = Math.max(3, count) * (type === 'star' ? 2 : 1);
    ring((a) => {
      const i = Math.round((a / (2 * Math.PI)) * N);
      const k = type === 'star' && i % 2 ? 0.45 : 1;
      return [(k * w * Math.sin(a)) / 2, (-k * h * Math.cos(a)) / 2];
    }, N);
  } else if (type === 'rows' || type === 'grid') {
    for (let i = 0; i <= count; i++) {
      const y = -h / 2 + (h * i) / count;
      out.push([
        [-w / 2, y],
        [w / 2, y],
      ]);
    }
    if (type === 'grid') {
      for (let i = 0; i <= count; i++) {
        const x = -w / 2 + (w * i) / count;
        out.push([
          [x, -h / 2],
          [x, h / 2],
        ]);
      }
    }
  }
  return out;
}

const SEVEN_SEG_DEF: Record<string, [number, number, number, number]> = {
  a: [0, 0, 2, 0],
  b: [2, 0, 2, 2],
  c: [2, 2, 2, 4],
  d: [0, 4, 2, 4],
  e: [0, 2, 0, 4],
  f: [0, 0, 0, 2],
  g: [0, 2, 2, 2],
};

const SEVEN_SEG_DIGITS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abfgcd',
};

export function generateShadeStrip(
  params: StripParams,
  settings: PlotSettings
): { element: PlotElement; warning: string } {
  const n = Math.round(clamp(params.n, 2, 10));
  const sz = clamp(params.sz, 5, 40);
  const ly = Math.round(clamp(params.ly, 1, 8));
  const sp = clamp(params.sp, 0.2, 5);
  const p1 = clamp(params.pr, 0, 6);
  const p2 = clamp(params.pr2, 0, 6);
  const retraceStep = Math.round(clamp(params.rp, 0, 3));
  const gapx = 3;
  const lines: Point[][] = [];
  const tones: number[] = [];
  const prTs: number[] = [];

  const pushLine = (l: Point[], toneVal: number, ratioVal: number) => {
    lines.push(l);
    tones.push(p1 === p2 ? 1 : toneVal);
    prTs.push(clamp(ratioVal, 0, 1));
  };

  for (let i = 0; i < n; i++) {
    const x0 = i * (sz + gapx);
    const h = sz / 2;
    const N = Math.round((i * ly) / (n - 1));
    // Box 0 is untouched white paper; active boxes progress from 0 (whisper-light) to 1 (burnished black)
    const boxNorm = i === 0 ? 0 : n <= 2 ? 1 : (i - 1) / (n - 2);
    const boxRatio = Number(Math.pow(boxNorm, 2.4).toFixed(3));
    const boxTone = Math.min(3, Math.max(1, Math.round(1 + boxNorm * 2)));
    const boxSp = Math.max(0.26, sp * (i === 0 ? 1 : 1.25 - 0.87 * boxNorm));

    // Faint border outline always drawn once at gentle starting pressure
    pushLine(
      [
        [x0, 0],
        [x0 + sz, 0],
        [x0 + sz, sz],
        [x0, sz],
        [x0, 0],
      ],
      1,
      0
    );

    const drawHatch = (
      angleDeg: number,
      offsetShift: number,
      ratioVal: number,
      repeatPasses = 1
    ) => {
      const angle = angleDeg * (Math.PI / 180);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const poly: Point[] = [];
      let row = 0;
      for (let o = -sz + offsetShift; o < sz; o += boxSp, row++) {
        let lo = -sz;
        let hi = sz;
        for (const [p, d] of [
          [-o * s, c],
          [o * c, s],
        ] as Array<[number, number]>) {
          if (Math.abs(d) < 1e-6) {
            if (Math.abs(p) > h) hi = lo;
            continue;
          }
          const u = (-h - p) / d;
          const v = (h - p) / d;
          lo = Math.max(lo, Math.min(u, v));
          hi = Math.min(hi, Math.max(u, v));
        }
        if (hi - lo > 0.5) {
          const seg = [lo, hi].map((t): Point => [x0 + h + t * c - o * s, h + t * s + o * c]);
          if (row % 2 === 1) seg.reverse();
          poly.push(seg[0], seg[1]);
        }
      }
      if (poly.length > 1) {
        pushLine(retracePolyline(poly, repeatPasses), boxTone, ratioVal);
      }
    };

    const layerAngles = [0, 90, 45, 135, 22, 112, 67, 157];
    for (let k = 0; k < N; k++) {
      const a = params.an + (params.sameAngle ? 0 : layerAngles[k % layerAngles.length]);
      const shift = params.sameAngle ? (boxSp * k) / Math.max(1, N) : boxSp / 2;
      // Progressive pressure + progressive back-and-forth retracing per darker level: 1, 1+rp, 1+2*rp...
      const layerFrac = N <= 1 ? 1 : (k + 1) / N;
      const strokeRatio = Number((boxRatio * (0.4 + 0.6 * layerFrac)).toFixed(3));
      const layerRetrace = 1 + k * retraceStep;
      drawHatch(a, shift, strokeRatio, layerRetrace);
    }

    // Extra burnishing repetition on the darkest boxes to pack graphite into solid black
    if (i >= 1 && i === n - 2 && n >= 5) {
      drawHatch(
        params.an + 90,
        boxSp * 0.3,
        boxRatio,
        Math.max(1, Math.floor((1 + Math.max(0, N - 2) * retraceStep) * 0.5))
      );
    }
    if (i >= 1 && i === n - 1 && n >= 3) {
      const peakRetrace = Math.max(2, 1 + Math.max(0, N - 1) * retraceStep);
      drawHatch(params.an + 90, boxSp * 0.25, 1, peakRetrace);
      drawHatch(params.an, boxSp * 0.5, 1, Math.max(2, Math.ceil(peakRetrace * 0.6)));
    }

    const segs = SEVEN_SEG_DIGITS[String(N)] || '';
    for (const q of segs) {
      const [a, b, c, d] = SEVEN_SEG_DEF[q];
      pushLine(
        [
          [x0 + h - 1 + a, sz + 2 + b],
          [x0 + h - 1 + c, sz + 2 + d],
        ],
        1,
        0.15
      );
    }
  }

  const { base } = normalizeLines(lines);
  const [mx, my] = getPaperCenter(settings);
  const width = n * sz + (n - 1) * gapx;
  const element: PlotElement = {
    id: `strip_${Date.now()}`,
    name: 'شريط الدرجات',
    base,
    x: mx,
    y: my,
    w: width,
    rot: 0,
    m: 1,
    fill: false,
    wt: 1,
    passes: 1,
    pen: clamp(params.pn, 0.1, 3),
    strip: true,
    c: null,
  };

  if (p1 === p2) {
    element.bpr = p1;
  } else {
    element.tone = tones;
    element.prT = prTs;
    element.pls = [p1, (p1 + p2) / 2, p2];
  }

  const pw = parseNum(settings.pw) || 210;
  const warning =
    width > pw ? 'الشريط أعرض من الورقة، قلّل عدد المربعات أو ضلعها.' : '';
  return { element, warning };
}

export function generateCustomPressElement(
  config: CustomPressTestConfig,
  settings: PlotSettings
): { element: PlotElement; warning: string } {
  const count = Math.max(2, Math.min(12, Math.round(config.count || 6)));
  const startPress = Math.max(0, Math.min(6, Number(config.startPress) || 0));
  const stepPress = Math.max(0, Math.min(3, Number(config.stepPress) || 0));
  const repeatsStart = Math.max(1, Math.min(10, Math.round(config.repeatsStart || 1)));
  const repeatsStep = Math.max(0, Math.min(5, Math.round(config.repeatsStep || 0)));
  const len = Math.max(20, Math.min(150, Number(config.lineLength) || 75));

  const specs: Array<{ index: number; press: number; repeats: number; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const press = +Math.min(6, startPress + i * stepPress).toFixed(2);
    const repeats = Math.min(12, repeatsStart + i * repeatsStep);
    const pressStr = Number.isInteger(press) ? String(press) : press.toFixed(2).replace(/0$/, '');
    const label = repeats > 1 ? `${i + 1}-${pressStr}x${repeats}` : `${i + 1}-${pressStr}`;
    specs.push({ index: i + 1, press, repeats, label });
  }

  const pMin = Math.min(...specs.map((s) => s.press));
  const pMax = Math.max(...specs.map((s) => s.press));
  const tip = parseNum(settings.tip);
  const labelPr = Math.max(
    pMin,
    Math.min(pMax, Number.isNaN(tip) ? 0.5 : Math.min(tip - 0.5, Math.max(0.35, parseNum(settings.press) || 0.5)))
  );
  const dy = specs.length <= 6 ? 9 : specs.length <= 9 ? 7.5 : 6.5;

  const lines: Point[][] = [];
  const tones: number[] = [];
  const prTs: number[] = [];
  const push = (pts: Point[], pressVal: number) => {
    lines.push(pts);
    const ratio = pMax > pMin ? clamp((pressVal - pMin) / (pMax - pMin), 0, 1) : 0;
    prTs.push(Number(ratio.toFixed(4)));
    tones.push(ratio < 0.33 ? 1 : ratio < 0.67 ? 2 : 3);
  };

  const LABEL_SEGS: Record<string, [number, number, number, number]> = {
    a: [0, 0, 2.2, 0],
    b: [2.2, 0, 2.2, 2],
    c: [2.2, 2, 2.2, 4],
    d: [0, 4, 2.2, 4],
    e: [0, 2, 0, 4],
    f: [0, 0, 0, 2],
    g: [0, 2, 2.2, 2],
  };
  const LABEL_MAP: Record<string, string> = { ...SEVEN_SEG_DIGITS, '-': 'g' };

  specs.forEach((sp, i) => {
    const y = i * dy;
    const pts: Point[] = [[0, y]];
    for (let r = 0; r < sp.repeats; r++) {
      pts.push([r % 2 === 0 ? len : 0, y]);
    }
    push(pts, sp.press);

    let lx = -(sp.label.length * 3.5 + 4);
    for (const ch of sp.label) {
      if (ch === '.') {
        push(
          [
            [lx + 0.8, y + 2],
            [lx + 1.3, y + 2],
          ],
          labelPr
        );
        lx += 3;
        continue;
      }
      if (ch === 'x') {
        push(
          [
            [lx, y - 1.5],
            [lx + 2.2, y + 1.5],
          ],
          labelPr
        );
        push(
          [
            [lx, y + 1.5],
            [lx + 2.2, y - 1.5],
          ],
          labelPr
        );
      } else {
        for (const q of LABEL_MAP[ch] || '') {
          const [a, b, c, d] = LABEL_SEGS[q];
          push(
            [
              [lx + a, y - 2 + b],
              [lx + c, y - 2 + d],
            ],
            labelPr
          );
        }
      }
      lx += 3.5;
    }
  });

  let minX = Infinity;
  let maxX = -Infinity;
  for (const l of lines) {
    for (const [px] of l) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
    }
  }
  const totalW = Math.max(20, +(maxX - minX).toFixed(2));
  const { base } = normalizeLines(lines);
  const [mx, my] = getPaperCenter(settings);
  const element: PlotElement = {
    id: `cpress_${Date.now()}`,
    name: 'اختبار ضغط مخصص',
    base,
    x: mx,
    y: my,
    w: totalW,
    rot: 0,
    m: 1,
    fill: false,
    wt: 1,
    passes: 1,
    strip: true,
    c: null,
  };

  if (pMin === pMax) {
    element.bpr = pMin;
  } else {
    element.tone = tones;
    element.prT = prTs;
    element.pls = [pMin, Number(((pMin + pMax) / 2).toFixed(2)), pMax];
  }

  let warning = '';
  if (!Number.isNaN(tip) && tip < pMax + 0.5) {
    warning = `أعلى ضغط في الاختبار (${pMax} مم) محتاج بروز للقلم ${+(pMax + 0.5).toFixed(2)} مم على الأقل.`;
  }
  return { element, warning };
}
