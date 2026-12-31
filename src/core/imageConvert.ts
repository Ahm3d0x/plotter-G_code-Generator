import type { ConvParams, ImageConvertMode, Point } from '../types/plotter';
import { march, normalizeLines, rdp } from './geometry';

export interface ConvControlDef {
  key: keyof Pick<
    ConvParams,
    'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'mn'
  >;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  grayOnly?: boolean;
}

export const CONVERT_MODES: Array<{ key: ImageConvertMode; label: string }> = [
  { key: 'outline', label: 'حدود' },
  { key: 'edges', label: 'سكتش (الحواف)' },
  { key: 'levels', label: 'خطوط كنتور' },
  { key: 'hatch', label: 'تهشير متقاطع' },
  { key: 'waves', label: 'خطوط موجية' },
  { key: 'spiral', label: 'حلزوني' },
  { key: 'rings', label: 'دواير' },
  { key: 'dots', label: 'نقط' },
  { key: 'tones', label: '3 تقلات' },
  { key: 'gray', label: 'رمادي بالطبقات' },
];

export const CONV_CONTROLS: ConvControlDef[] = [
  { key: 'br', label: 'الإضاءة', shortLabel: 'الإضاءة', min: -100, max: 100, step: 1, defaultValue: 0 },
  { key: 'ct', label: 'التباين', shortLabel: 'التباين', min: -80, max: 150, step: 1, defaultValue: 20 },
  { key: 'bl', label: 'تنعيم', shortLabel: 'تنعيم', min: 0, max: 6, step: 1, defaultValue: 1 },
  { key: 'th', label: 'حد الغامق', shortLabel: 'الغامق', min: 20, max: 240, step: 1, defaultValue: 140 },
  { key: 'sp', label: 'المسافة بين الخطوط (مم)', shortLabel: 'المسافة', min: 0.3, max: 6, step: 0.1, defaultValue: 1.5 },
  { key: 'an', label: 'زاوية الخطوط', shortLabel: 'الزاوية', min: 0, max: 180, step: 1, defaultValue: 45 },
  { key: 'lv', label: 'عدد الدرجات', shortLabel: 'الدرجات', min: 1, max: 8, step: 1, defaultValue: 3 },
  { key: 'lay', label: 'الطبقات (0 مختلفة، 1 نفس الزاوية)', shortLabel: 'الطبقات', min: 0, max: 1, step: 1, defaultValue: 0, grayOnly: true },
  { key: 'pg', label: 'الضغط (0 ثابت، 1 يزيد مع الغامق)', shortLabel: 'الضغط', min: 0, max: 1, step: 1, defaultValue: 0, grayOnly: true },
  { key: 'mn', label: 'امسح الخطوط الأقصر من (مم)', shortLabel: 'أقل طول', min: 0, max: 8, step: 0.1, defaultValue: 1 },
];

export function clampAndSnap(value: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, value));
  if (step <= 0) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.max(min, Math.min(max, snapped));
  const stepStr = String(step);
  const dotIdx = stepStr.indexOf('.');
  const decimals = dotIdx === -1 ? 0 : stepStr.length - dotIdx - 1;
  return Number(bounded.toFixed(decimals));
}

export function verticalPointerToValue(
  clientY: number,
  rectTop: number,
  rectHeight: number,
  min: number,
  max: number,
  step: number
): number {
  if (rectHeight <= 0) return clampAndSnap(min, min, max, step);
  const ratio = Math.max(0, Math.min(1, 1 - (clientY - rectTop) / rectHeight));
  return clampAndSnap(min + ratio * (max - min), min, max, step);
}

export const DEFAULT_CONV_PARAMS = (): ConvParams => ({
  mode: 'edges',
  inv: false,
  br: 0,
  ct: 20,
  bl: 1,
  th: 140,
  sp: 1.5,
  an: 45,
  lv: 3,
  lay: 0,
  pg: 0,
  blk: true,
  mn: 1,
});

export const GRAY_PRESET: Partial<ConvParams> = {
  mode: 'gray',
  lv: 5,
  sp: 0.9,
  ct: 45,
  br: 0,
  bl: 1,
  mn: 0.4,
  an: 45,
  lay: 0,
  pg: 1,
  blk: true,
};

export interface ConvertResult {
  base: Point[][];
  wts?: number[];
  tone?: number[];
  prT?: number[];
  lineCount: number;
  warning: string;
}

/**
 * Pure grayscale + blur filter operating directly on RGBA pixel data.
 * Safe to run inside a Web Worker or Node unit tests.
 */
export function buildGrayBuffer(
  rgba: Uint8ClampedArray,
  W: number,
  H: number,
  p: ConvParams
): Float32Array {
  const g = new Float32Array(W * H);
  const k = (100 + p.ct) / 100;
  for (let i = 0; i < W * H; i++) {
    const idx = i * 4;
    let v = rgba[idx] * 0.3 + rgba[idx + 1] * 0.6 + rgba[idx + 2] * 0.1;
    v = (v - 128) * k + 128 + p.br;
    if (v < 0) v = 0;
    else if (v > 255) v = 255;
    g[i] = p.inv ? 255 - v : v;
  }

  for (let n = 0; n < p.bl; n++) {
    const t = g.slice();
    for (let j = 1; j < H - 1; j++) {
      const row = j * W;
      for (let i = 1; i < W - 1; i++) {
        const q = row + i;
        g[q] =
          (t[q] * 4 +
            2 * (t[q - 1] + t[q + 1] + t[q - W] + t[q + W]) +
            t[q - W - 1] +
            t[q - W + 1] +
            t[q + W - 1] +
            t[q + W + 1]) /
          16;
      }
    }
  }
  return g;
}

/** Converts raw RGBA pixels into normalized plotter vector paths. */
export function convertRgbaToPaths(
  rgba: Uint8ClampedArray,
  W: number,
  H: number,
  p: ConvParams,
  mm: number
): ConvertResult {
  const g = buildGrayBuffer(rgba, W, H, p);
  const px = W / (mm || 1);
  const sp = Math.max(2, p.sp * px);

  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= W - 0.5 || y >= H - 0.5 ? 255 : g[Math.round(y) * W + Math.round(x)];
  const dark = (x: number, y: number): number => Math.max(0, (p.th + 60 - at(x, y)) / (p.th + 60));

  let out: Point[][] = [];
  let wts: number[] | undefined;
  let tone: number[] | undefined;
  let prT: number[] | undefined;

  const pushRun = (pts: Array<Point | null>) => {
    let line: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (q) {
        line.push(q);
      } else {
        if (line.length > 1) out.push(line);
        line = [];
      }
    }
    if (line.length > 1) out.push(line);
  };

  const N = Math.max(1, Math.round(p.lv));
  const R = Math.hypot(W, H) / 2;

  if (p.mode === 'outline') {
    out = march(W, H, (i, j) => g[j * W + i] < p.th);
  } else if (p.mode === 'levels') {
    for (let k = 1; k <= N; k++) {
      const lim = (p.th * k) / N;
      out.push(...march(W, H, (i, j) => g[j * W + i] < lim));
    }
  } else if (p.mode === 'hatch') {
    const offsets = [0, 90, 45, 135, 22, 112, 67, 157];
    for (let k = 0; k < N; k++) {
      const a = ((p.an + offsets[k % offsets.length]) * Math.PI) / 180;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const lim = (p.th * (N - k)) / N;
      for (let o = -R; o <= R; o += sp) {
        const pts: Array<Point | null> = [];
        for (let t = -R; t <= R; t++) {
          const x = W / 2 + t * cs - o * sn;
          const y = H / 2 + t * sn + o * cs;
          pts.push(at(x, y) < lim ? [x, y] : null);
        }
        pushRun(pts);
      }
    }
  } else if (p.mode === 'waves') {
    for (let y = sp / 2; y < H; y += sp) {
      const pts: Array<Point | null> = [];
      let ph = 0;
      for (let x = 0; x < W; x++) {
        const k = dark(x, y);
        ph += 0.15 + (k * 9) / sp;
        pts.push(k > 0.05 ? [x, y + Math.sin(ph) * k * sp * 0.48] : null);
      }
      pushRun(pts);
    }
  } else if (p.mode === 'spiral' || p.mode === 'rings') {
    const ring = p.mode === 'rings';
    const pts: Array<Point | null> = [];
    let ph = 0;
    for (let r = sp / 2, a = 0; r < R; ) {
      a += 1.2 / r;
      if (ring) {
        if (a > 2 * Math.PI) {
          a = 0;
          r += sp;
          pts.push(null);
        }
      } else {
        r += (sp * 1.2) / (2 * Math.PI * r);
      }
      const k = dark(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a));
      ph += 0.2 + (k * 9) / sp;
      const rr = r + Math.sin(ph) * k * sp * 0.48;
      pts.push(k > 0.05 ? [W / 2 + rr * Math.cos(a), H / 2 + rr * Math.sin(a)] : null);
    }
    pushRun(pts);
  } else if (p.mode === 'dots') {
    const s = Math.max(2, sp * 0.7);
    const err: number[] = [];
    let row = 0;
    for (let y = s / 2; y < H; y += s, row++) {
      let e = 0;
      let col = 0;
      for (let x = s / 2; x < W; x += s, col++) {
        const v = dark(x, y) + e + (err[col] || 0);
        const dot = v > 0.5;
        const rest = v - (dot ? 1 : 0);
        e = rest / 2;
        err[col] = rest / 2;
        if (dot) {
          const jx = (((row * 7 + col * 13) % 5) - 2) * s * 0.08;
          const d = 0.2 * px;
          out.push([
            [x + jx, y],
            [x + jx + d, y + d * 0.3],
          ]);
        }
      }
    }
  } else if (p.mode === 'edges') {
    const M = new Float32Array(W * H);
    const D = new Uint8Array(W * H);
    for (let j = 1; j < H - 1; j++) {
      for (let i = 1; i < W - 1; i++) {
        const q = j * W + i;
        const gx =
          g[q - W + 1] + 2 * g[q + 1] + g[q + W + 1] - g[q - W - 1] - 2 * g[q - 1] - g[q + W - 1];
        const gy =
          g[q + W - 1] + 2 * g[q + W] + g[q + W + 1] - g[q - W - 1] - 2 * g[q - W] - g[q - W + 1];
        M[q] = Math.hypot(gx, gy);
        D[q] = Math.round((Math.atan2(gy, gx) / Math.PI) * 4 + 4) % 4;
      }
    }
    const thr = Math.max(15, 260 - p.th);
    const E = new Uint8Array(W * H);
    const step = [1, W + 1, W, W - 1];
    for (let q = W + 1; q < W * (H - 1) - 1; q++) {
      const s = step[D[q]];
      if (M[q] > thr && M[q] >= M[q - s] && M[q] > M[q + s]) E[q] = 1;
    }
    const nb = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
    const walk = (start: number): Point[] => {
      const l: Point[] = [];
      let q = start;
      while (true) {
        let nextDir: number | undefined;
        for (let k = 0; k < nb.length; k++) {
          const nq = q + nb[k];
          if (nq >= 0 && nq < W * H && E[nq]) {
            nextDir = nb[k];
            break;
          }
        }
        if (nextDir === undefined) return l;
        q += nextDir;
        E[q] = 0;
        l.push([q % W, (q / W) | 0]);
      }
    };
    for (let q = 0; q < W * H; q++) {
      if (E[q]) {
        E[q] = 0;
        const a = walk(q);
        const b = walk(q);
        const l: Point[] = [...a.reverse(), [q % W, (q / W) | 0], ...b];
        if (l.length > 2) out.push(l);
      }
    }
  } else if (p.mode === 'tones') {
    wts = [];
    const bands: Array<[number, number, number]> = [
      [3, 0, p.th * 0.55],
      [2, p.th * 0.55, p.th],
      [1, p.th, Math.min(250, p.th + 60)],
    ];
    for (const [w, lo, hi] of bands) {
      for (const l of march(W, H, (i, j) => {
        const v = g[j * W + i];
        return v >= lo && v < hi;
      })) {
        out.push(l);
        wts.push(w);
      }
    }
  } else if (p.mode === 'gray') {
    const usePressure = Boolean(p.pg);
    const useBlackBoost = p.blk !== false;
    if (usePressure) {
      tone = [];
      prT = [];
    }
    const offsets = [0, 90, 45, 135, 22, 112, 67, 157];

    const traceLayer = (
      angleDeg: number,
      lim: number,
      layerSp: number,
      shift: number,
      toneLevel: number,
      ratio: number
    ) => {
      const a = (angleDeg * Math.PI) / 180;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      let row = 0;
      for (let o = -R + shift; o <= R; o += layerSp, row++) {
        const from = out.length;
        const pts: Array<Point | null> = [];
        for (let t = -R; t <= R; t++) {
          const x = W / 2 + t * cs - o * sn;
          const y = H / 2 + t * sn + o * cs;
          pts.push(at(x, y) < lim ? [x, y] : null);
        }
        pushRun(pts);
        if (row % 2) {
          out.push(
            ...out
              .splice(from)
              .reverse()
              .map((l) => l.reverse())
          );
        }
        if (tone) {
          while (tone.length < out.length) {
            tone.push(toneLevel);
          }
        }
        if (prT) {
          while (prT.length < out.length) {
            prT.push(ratio);
          }
        }
      }
    };

    for (let k = 0; k < N; k++) {
      const tNorm = N <= 1 ? 0.5 : k / (N - 1);
      const angleDeg = p.an + (p.lay ? 0 : offsets[k % offsets.length]);
      // Wide tonal separation: pure white highlights (>228) untouched, black core (<42) fully saturated
      const lim = N <= 1 ? p.th : 228 - tNorm * 186;
      // Progressive line density: whisper-light airy top layer -> tight burnished black bottom layer
      const spFactor = useBlackBoost ? 1.45 - 1.03 * tNorm : 1;
      const layerSp = Math.max(1.2, sp * spFactor);
      const shift = p.lay ? layerSp * ((k * 0.618) % 1) : layerSp / 2;
      const toneLevel =
        N <= 1 ? 2 : Math.min(3, Math.max(1, Math.round(1 + tNorm * 2)));
      // Smooth continuous pressure curve (power 1.15 keeps lights gentle and pushes shadows firmly toward black)
      const ratio = N <= 1 ? 0.5 : Number(Math.pow(tNorm, 1.15).toFixed(3));

      traceLayer(angleDeg, lim, layerSp, shift, toneLevel, ratio);

      // Extra orthogonal cross-burnish pass on the darkest shadow core so black areas have zero white specks
      if (useBlackBoost && N >= 2 && k === N - 1) {
        traceLayer(angleDeg + 90, lim, layerSp, layerSp * 0.25, 3, 1);
      }
    }
  }

  if (p.mode !== 'dots') {
    const minPx = p.mn * px;
    const lenOf = (l: Point[]): number => {
      let s = 0;
      for (let i = 1; i < l.length; i++) {
        s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
      }
      return s;
    };
    const keep = out.map((l) => lenOf(l) >= minPx);
    if (wts) wts = wts.filter((_, i) => keep[i]);
    if (tone) tone = tone.filter((_, i) => keep[i]);
    if (prT) prT = prT.filter((_, i) => keep[i]);
    out = out.filter((_, i) => keep[i]).map((l) => rdp(l, 0.6));
  }

  const { base } = normalizeLines(out, [0, W, 0, H]);
  const warning = !out.length
    ? 'الإعدادات دي مطلعتش خطوط. غيّر حد الغامق.'
    : out.length > 14000
      ? 'خطوط كتير جدًا، الملف هيبقى تقيل. كبّر المسافة أو التنعيم.'
      : '';

  return { base, wts, tone, prT, lineCount: out.length, warning };
}
