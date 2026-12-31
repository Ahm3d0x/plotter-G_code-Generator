import type { Point } from '../types/plotter';
import { rdp } from './geometry';

/**
 * Word-wraps multi-paragraph text without splitting short lines.
 * Preserves intentional empty/manual breaks while wrapping long prose paragraphs cleanly at spaces.
 */
export function wrapTextLines(rawText: string, maxCols = 0): string[] {
  const paragraphs = rawText.replace(/\r/g, '').split('\n');
  const rows: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      if (rows.length > 0 && rows[rows.length - 1] !== '') {
        rows.push('');
      }
      continue;
    }
    if (!maxCols || maxCols <= 0 || trimmed.length <= maxCols) {
      rows.push(trimmed);
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        if (word.length <= maxCols) {
          current = word;
        } else {
          // Hard split extraordinarily long unbroken tokens
          for (let i = 0; i < word.length; i += maxCols) {
            const slice = word.slice(i, i + maxCols);
            if (i + maxCols < word.length) rows.push(slice);
            else current = slice;
          }
        }
      } else if (current.length + 1 + word.length <= maxCols) {
        current += ' ' + word;
      } else {
        rows.push(current);
        if (word.length <= maxCols) {
          current = word;
        } else {
          current = '';
          for (let i = 0; i < word.length; i += maxCols) {
            const slice = word.slice(i, i + maxCols);
            if (i + maxCols < word.length) rows.push(slice);
            else current = slice;
          }
        }
      }
    }
    if (current) rows.push(current);
  }

  // Trim trailing blank lines
  while (rows.length > 0 && rows[rows.length - 1] === '') {
    rows.pop();
  }
  return rows;
}

/**
 * Zhang-Suen morphological thinning algorithm.
 * Converts a binary foreground mask (1 = ink, 0 = background) into a 1px skeleton
 * while preserving endpoints, connectivity, and isolated diacritic dots.
 */
export function skeletonizeBinary(
  input: Uint8Array,
  w: number,
  h: number,
  maxPasses = 40
): Uint8Array {
  const img = new Uint8Array(input);
  const toDelete: number[] = [];

  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;

    for (let step = 0; step < 2; step++) {
      toDelete.length = 0;
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          if (img[idx] === 0) continue;

          const p2 = img[idx - w];
          const p3 = img[idx - w + 1];
          const p4 = img[idx + 1];
          const p5 = img[idx + w + 1];
          const p6 = img[idx + w];
          const p7 = img[idx + w - 1];
          const p8 = img[idx - 1];
          const p9 = img[idx - w - 1];

          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;

          const A =
            (p2 === 0 && p3 === 1 ? 1 : 0) +
            (p3 === 0 && p4 === 1 ? 1 : 0) +
            (p4 === 0 && p5 === 1 ? 1 : 0) +
            (p5 === 0 && p6 === 1 ? 1 : 0) +
            (p6 === 0 && p7 === 1 ? 1 : 0) +
            (p7 === 0 && p8 === 1 ? 1 : 0) +
            (p8 === 0 && p9 === 1 ? 1 : 0) +
            (p9 === 0 && p2 === 1 ? 1 : 0);
          if (A !== 1) continue;

          if (step === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) {
              toDelete.push(idx);
            }
          } else {
            if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) {
              toDelete.push(idx);
            }
          }
        }
      }

      if (toDelete.length > 0) {
        changed = true;
        for (let i = 0; i < toDelete.length; i++) {
          img[toDelete[i]] = 0;
        }
      }
    }

    if (!changed) break;
  }

  return img;
}

/** Gentle 3-point midpoint smoothing preserving endpoints and closed-loop continuity */
function smoothPolyline(pts: Point[], isClosed: boolean): Point[] {
  if (pts.length < 4) return pts;
  const out: Point[] = [];
  if (isClosed) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      out.push([
        +(0.22 * prev[0] + 0.56 * curr[0] + 0.22 * next[0]).toFixed(2),
        +(0.22 * prev[1] + 0.56 * curr[1] + 0.22 * next[1]).toFixed(2),
      ]);
    }
    out.push([...out[0]]);
    return out;
  }

  out.push(pts[0]);
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    out.push([
      +(0.22 * prev[0] + 0.56 * curr[0] + 0.22 * next[0]).toFixed(2),
      +(0.22 * prev[1] + 0.56 * curr[1] + 0.22 * next[1]).toFixed(2),
    ]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Extracts smooth connected pen-stroke polylines from a 1px skeleton grid.
 * Preserves isolated Arabic dots/diacritics, prunes tiny junction pixel spurs,
 * and orders strokes along the writing direction (`rtl` vs `ltr`) to minimize travel.
 */
export function traceSkeletonToPolylines(
  skel: Uint8Array,
  w: number,
  h: number,
  opts: { rtl?: boolean; yOffset?: number; simplifyEps?: number } = {}
): Point[][] {
  const rtl = Boolean(opts.rtl);
  const yOff = opts.yOffset || 0;
  const eps = opts.simplifyEps ?? 0.42;

  const active: number[] = [];
  const adj = new Map<number, number[]>();

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (skel[idx] === 0) continue;
      active.push(idx);
      const nb: number[] = [];
      // 4-connected neighbors
      const n = y > 0 && skel[idx - w] ? idx - w : -1;
      const s = y < h - 1 && skel[idx + w] ? idx + w : -1;
      const we = x > 0 && skel[idx - 1] ? idx - 1 : -1;
      const ea = x < w - 1 && skel[idx + 1] ? idx + 1 : -1;
      if (n >= 0) nb.push(n);
      if (ea >= 0) nb.push(ea);
      if (s >= 0) nb.push(s);
      if (we >= 0) nb.push(we);
      // Diagonals ONLY when no shared 4-neighbor bridges the corner (prevents 3-cycles)
      if (x < w - 1 && y > 0 && skel[idx - w + 1] && n < 0 && ea < 0) nb.push(idx - w + 1);
      if (x < w - 1 && y < h - 1 && skel[idx + w + 1] && s < 0 && ea < 0) nb.push(idx + w + 1);
      if (x > 0 && y < h - 1 && skel[idx + w - 1] && s < 0 && we < 0) nb.push(idx + w - 1);
      if (x > 0 && y > 0 && skel[idx - w - 1] && n < 0 && we < 0) nb.push(idx - w - 1);
      adj.set(idx, nb);
    }
  }

  const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const visitedEdges = new Set<string>();
  const rawStrokes: Array<{ pts: Point[]; spurCandidate: boolean; closed: boolean }> = [];

  const ptOf = (idx: number): Point => [idx % w, Math.floor(idx / w) + yOff];

  // 1. Preserve isolated single-pixel dots (e.g. Arabic diacritic dots after heavy thinning)
  for (const idx of active) {
    if ((adj.get(idx)?.length || 0) === 0) {
      const [px, py] = ptOf(idx);
      rawStrokes.push({
        pts: [
          [px - 0.35, py],
          [px + 0.35, py],
        ],
        spurCandidate: false,
        closed: false,
      });
    }
  }

  const unvisitedOf = (idx: number) =>
    (adj.get(idx) || []).filter((nb) => !visitedEdges.has(edgeKey(idx, nb)));

  const walkChain = (start: number, firstNext: number) => {
    const chainIdx = [start, firstNext];
    visitedEdges.add(edgeKey(start, firstNext));
    let prev = start;
    let curr = firstNext;

    while (true) {
      const currDeg = adj.get(curr)?.length || 0;
      const avail = unvisitedOf(curr);
      if (avail.length === 0) break;

      if (currDeg === 2) {
        const next = avail[0];
        visitedEdges.add(edgeKey(curr, next));
        chainIdx.push(next);
        prev = curr;
        curr = next;
        if (curr === start) break;
      } else {
        // At a junction (deg >= 3), continue along the straightest collinear angle
        // so intersecting strokes draw naturally as continuous curves without breaking.
        const [px, py] = ptOf(prev);
        const [cx, cy] = ptOf(curr);
        const vx = cx - px;
        const vy = cy - py;
        const vLen = Math.hypot(vx, vy) || 1;
        let best = -1;
        let bestDot = 0.35; // require reasonably straight continuation (< ~70 deg turn)
        for (const cand of avail) {
          const [nx, ny] = ptOf(cand);
          const wx = nx - cx;
          const wy = ny - cy;
          const wLen = Math.hypot(wx, wy) || 1;
          const dot = (vx * wx + vy * wy) / (vLen * wLen);
          if (dot > bestDot) {
            bestDot = dot;
            best = cand;
          }
        }
        if (best < 0) break;
        visitedEdges.add(edgeKey(curr, best));
        chainIdx.push(best);
        prev = curr;
        curr = best;
        if (curr === start) break;
      }
    }

    const startDeg = adj.get(start)?.length || 0;
    const endDeg = adj.get(curr)?.length || 0;
    const closed = start === curr && chainIdx.length > 3;
    const spurCandidate =
      !closed &&
      chainIdx.length <= 4 &&
      ((startDeg === 1 && endDeg >= 3) || (endDeg === 1 && startDeg >= 3));

    rawStrokes.push({
      pts: chainIdx.map(ptOf),
      spurCandidate,
      closed,
    });
  };

  // Start from degree-1 tips first (gives longest uninterrupted handwriting strokes)
  const tips = active.filter((idx) => (adj.get(idx)?.length || 0) === 1);
  if (rtl) tips.sort((a, b) => (b % w) - (a % w));
  else tips.sort((a, b) => (a % w) - (b % w));

  for (const tip of tips) {
    for (const nb of unvisitedOf(tip)) {
      walkChain(tip, nb);
    }
  }

  // Next, start from degree >= 3 junctions for remaining cross-bars
  for (const idx of active) {
    if ((adj.get(idx)?.length || 0) >= 3) {
      for (const nb of unvisitedOf(idx)) {
        walkChain(idx, nb);
      }
    }
  }

  // Finally, collect any remaining closed loops (e.g. 'o', 'م', 'ه', 'و')
  for (const idx of active) {
    for (const nb of unvisitedOf(idx)) {
      walkChain(idx, nb);
    }
  }

  const out: Point[][] = [];
  for (const st of rawStrokes) {
    if (st.spurCandidate) continue;
    let pts = st.pts;
    if (pts.length >= 4) {
      pts = smoothPolyline(pts, st.closed);
      pts = rdp(pts, eps);
    }
    if (pts.length >= 2) {
      out.push(pts);
    }
  }

  return orderRowStrokes(out, rtl);
}

/**
 * Orders strokes within a row along the natural writing direction (`rtl` for Arabic, `ltr` for Latin)
 * using directional nearest-neighbor so the plotter moves smoothly word-by-word instead of jumping back and forth.
 */
export function orderRowStrokes(strokes: Point[][], rtl: boolean): Point[][] {
  if (strokes.length <= 1) return strokes;
  const remaining = strokes.map((pts, i) => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const [x] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    return { pts, minX, maxX, idx: i };
  });

  // Sort anchor order by leading writing edge
  remaining.sort((a, b) => (rtl ? b.maxX - a.maxX : a.minX - b.minX));

  const ordered: Point[][] = [];
  let cur: Point = rtl ? remaining[0].pts[0] : remaining[0].pts[0];
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestRev = false;
    let bestScore = Infinity;

    // Inspect window of next ~12 directional candidates so nearby diacritics finish before moving far
    const windowSize = Math.min(remaining.length, 16);
    for (let i = 0; i < windowSize; i++) {
      const item = remaining[i];
      const pStart = item.pts[0];
      const pEnd = item.pts[item.pts.length - 1];
      const dStart = Math.hypot(pStart[0] - cur[0], pStart[1] - cur[1]) + i * 2.5;
      const dEnd = Math.hypot(pEnd[0] - cur[0], pEnd[1] - cur[1]) + i * 2.5;
      if (dStart < bestScore) {
        bestScore = dStart;
        bestIdx = i;
        bestRev = false;
      }
      if (dEnd < bestScore) {
        bestScore = dEnd;
        bestIdx = i;
        bestRev = true;
      }
    }

    const picked = remaining.splice(bestIdx, 1)[0];
    const finalPts = bestRev ? [...picked.pts].reverse() : picked.pts;
    ordered.push(finalPts);
    cur = finalPts[finalPts.length - 1];
  }

  return ordered;
}
