import type { PlotTextStyle, Point } from '../types/plotter';
import { defaultTextStyle, ensurePlotFontLoaded, getPlotFont } from './fonts';
import { march, rdp } from './geometry';
import {
  isPureVectorText,
  renderSingleLineVectorLines,
  type VectorFontVariant,
} from './singleLineFonts';
import {
  skeletonizeBinary,
  traceSkeletonToPolylines,
  wrapTextLines,
} from './textSkeleton';

export function parseSvgText(text: string): { lines: Point[][]; warning: string } {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  doc.querySelectorAll('script,foreignObject,image').forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((n) => {
    for (const a of [...n.attributes]) {
      if (/^on|href$/i.test(a.name)) n.removeAttribute(a.name);
    }
  });

  const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none';
  box.append(svg);
  document.body.append(box);

  let warning = '';
  try {
    if (svg.querySelector('text')) {
      warning = 'الملف فيه نص: حوّله لمسارات (Object to Path) وإلا مش هيترسم.';
    }

    const els = [
      ...svg.querySelectorAll('path,line,polyline,polygon,rect,circle,ellipse'),
    ].filter(
      (n): n is SVGGeometryElement =>
        !n.closest('defs,clipPath,mask,pattern,marker,symbol') &&
        typeof (n as SVGGeometryElement).getTotalLength === 'function' &&
        (n as SVGGeometryElement).getTotalLength() > 0
    );

    if (!els.length) {
      return { lines: [], warning };
    }

    const at = (n: SVGGeometryElement, m: DOMMatrix | null, d: number): Point => {
      const pt = n.getPointAtLength(d);
      const t = m ? pt.matrixTransform(m) : pt;
      return [t.x, t.y];
    };

    let minX = Infinity;
    let maxX = -Infinity;
    for (const n of els) {
      const m = n.getCTM();
      const L = n.getTotalLength();
      for (let i = 0; i <= 120; i++) {
        const p = at(n, m, (L * i) / 120);
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
      }
    }

    const span = maxX - minX;
    const k = 180 / (span || 1);
    const out: Point[][] = [];

    for (const n of els) {
      const m = n.getCTM();
      const L = n.getTotalLength();
      const sc = m ? Math.hypot(m.a, m.b) || 1 : 1;
      const N = Math.min(20000, Math.max(2, Math.ceil((L * sc * k) / 0.3)));
      let line: Point[] = [];
      for (let i = 0; i <= N; i++) {
        const p = at(n, m, (L * i) / N);
        const q = line[line.length - 1];
        if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) * k > 1) {
          out.push(line);
          line = [];
        }
        line.push(p);
      }
      if (line.length > 1) out.push(line);
    }

    return { lines: out, warning };
  } finally {
    box.remove();
  }
}

export function traceTextToLines(rawText: string): Point[][] {
  return traceStyledTextSync(defaultTextStyle(rawText, 'tajawal'));
}

export async function traceTextStyleToLines(style: PlotTextStyle): Promise<Point[][]> {
  await ensurePlotFontLoaded(style.fontId, style.weight, style.italic);
  return traceStyledTextSync(style);
}

function traceStyledTextSync(style: PlotTextStyle): Point[][] {
  const wrapCols = style.wrapCols ?? 48;
  const rows = wrapTextLines(style.text, wrapCols);
  if (!rows.some((r) => r.length > 0)) return [];

  const fontDef = getPlotFont(style.fontId);
  const strokeMode = style.strokeMode || fontDef.recommendedMode || 'single';

  // Fast pure-vector path for built-in single-line ballpoint / cursive / drafting fonts
  if (
    fontDef.vectorSingleLine &&
    strokeMode === 'single' &&
    isPureVectorText(style.text)
  ) {
    return renderSingleLineVectorLines(rows, {
      variant: fontDef.id as VectorFontVariant,
      italic: style.italic,
      letterGap: style.letterGap,
      lineHeight: style.lineHeight,
      align: style.align,
    });
  }

  // Per-row independent rasterization (supports huge multi-page texts without downsampling blur)
  const isSingle = strokeMode === 'single';
  const weight =
    isSingle && fontDef.hasLight
      ? 300
      : style.weight === 700 && fontDef.hasBold
        ? 700
        : style.weight === 300 && fontDef.hasLight
          ? 300
          : 400;
  const fontSize = isSingle ? 104 : 140;
  const fontSpec = `${style.italic ? 'italic ' : ''}${weight} ${fontSize}px "${fontDef.family}", "Noto Naskh Arabic", "Tajawal", Arial, sans-serif`;
  const strokePx = isSingle ? 0 : Math.max(0, Math.min(12, style.strokePx || 0));
  const lineHeightPx = Math.round(
    fontSize * Math.max(0.9, Math.min(2.2, style.lineHeight || 1.4))
  );

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return [];
  mctx.font = fontSpec;
  const mctxAny = mctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in mctxAny && style.letterGap) {
    mctxAny.letterSpacing = `${style.letterGap}px`;
  }

  const rowWidths = rows.map((row) => (row ? Math.ceil(mctx.measureText(row).width) : 0));
  const maxWidth = Math.max(120, ...rowWidths);
  const padX = Math.max(24, Math.ceil(strokePx * 2 + 22));
  const padY = Math.max(24, Math.ceil(strokePx * 2 + 24));
  const rowCanvasH = Math.ceil(fontSize * 1.65) + padY * 2;
  const maxRowPx = 2200;

  const out: Point[][] = [];

  rows.forEach((row, idx) => {
    if (!row) return;
    const rw = Math.max(48, rowWidths[idx]);
    const rawW = rw + padX * 2;
    const scale = rawW > maxRowPx ? maxRowPx / rawW : 1;
    const W = Math.max(64, Math.round(rawW * scale));
    const H = Math.max(48, Math.round(rowCanvasH * scale));

    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.scale(scale, scale);

    const rowHasArabic = /[\u0600-\u06ff]/.test(row);
    ctx.font = fontSpec;
    ctx.direction = rowHasArabic ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const drawAny = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    if ('letterSpacing' in drawAny && style.letterGap) {
      drawAny.letterSpacing = `${style.letterGap}px`;
    }

    const cx = rawW / 2;
    const cy = rowCanvasH / 2;
    if (strokePx > 0) {
      ctx.strokeStyle = '#000';
      ctx.lineWidth = strokePx * 1.4;
      ctx.strokeText(row, cx, cy);
    }
    ctx.fillStyle = '#000';
    ctx.fillText(row, cx, cy);
    ctx.restore();

    const d = ctx.getImageData(0, 0, W, H).data;
    const alignOffsetX =
      style.align === 'left'
        ? 0
        : style.align === 'right'
          ? maxWidth - rw
          : (maxWidth - rw) / 2;
    const yOff = idx * lineHeightPx;
    const invScale = 1 / scale;

    if (isSingle) {
      const mask = new Uint8Array(W * H);
      for (let j = 1; j < H - 1; j++) {
        for (let i = 1; i < W - 1; i++) {
          const n = (j * W + i) * 4;
          const lum = d[n] * 0.3 + d[n + 1] * 0.59 + d[n + 2] * 0.11;
          if (lum < 155) mask[j * W + i] = 1;
        }
      }
      const skel = skeletonizeBinary(mask, W, H);
      const rowStrokes = traceSkeletonToPolylines(skel, W, H, {
        rtl: rowHasArabic,
        yOffset: 0,
        simplifyEps: 0.42,
      });
      for (const line of rowStrokes) {
        out.push(
          line.map(([px, py]): Point => [
            +(alignOffsetX + px * invScale).toFixed(2),
            +(yOff + py * invScale).toFixed(2),
          ])
        );
      }
    } else {
      const contours = march(W, H, (i, j) => {
        const n = (j * W + i) * 4;
        return d[n] * 0.3 + d[n + 1] * 0.6 + d[n + 2] * 0.1 < 128;
      }).map((l) => rdp(l, 0.55));
      for (const line of contours) {
        if (line.length < 2) continue;
        out.push(
          line.map(([px, py]): Point => [
            +(alignOffsetX + px * invScale).toFixed(2),
            +(yOff + py * invScale).toFixed(2),
          ])
        );
      }
    }
  });

  return out;
}

export async function fileToOptimizedDataUrl(file: File, maxDim = 700): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const s = Math.min(1, maxDim / Math.max(im.width, im.height));
    const width = Math.max(1, Math.round(im.width * s));
    const height = Math.max(1, Math.round(im.height * s));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(im, 0, 0, width, height);
    return {
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function extractRgbaFromImage(
  im: HTMLImageElement,
  targetWidth = 500
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const width = targetWidth;
  const height = Math.max(1, Math.min(1500, Math.round((width * im.height) / (im.width || 1))));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { rgba: new Uint8ClampedArray(width * height * 4), width, height };
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(im, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  return { rgba: new Uint8ClampedArray(data), width, height };
}

export function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
