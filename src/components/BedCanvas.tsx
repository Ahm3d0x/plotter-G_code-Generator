import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crop,
  Hand,
  Maximize2,
  MousePointer2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ConvParams, NoticeState, PlotElement, PlotSettings } from '../types/plotter';
import {
  computeDrawingStats,
  computeElementGroups,
  computeLocalPaths,
  getBedSize,
  optimizePaths,
  parseNum,
} from '../core/geometry';
import {
  estimatePauseCount,
  formatDurationArabic,
  type PauseScheduleSummary,
} from '../core/gcode';
import { CONV_CONTROLS, clampAndSnap, verticalPointerToValue } from '../core/imageConvert';

interface BedCanvasProps {
  elements: PlotElement[];
  selectedId: string | null;
  settings: PlotSettings;
  notice: NoticeState | null;
  simValue: number;
  onSimChange: (v: number) => void;
  onSelectElement: (id: string | null) => void;
  onKeepHistory: () => void;
  onTransformChange: () => void;
  onRequestCrop: () => void;
  activeTab: string;
  activeConvKey: keyof Pick<
    ConvParams,
    'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'mn'
  >;
  onSelectConvKey: (
    k: keyof Pick<ConvParams, 'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'mn'>
  ) => void;
  onConvValueChange: (
    k: keyof Pick<ConvParams, 'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'mn'>,
    val: number,
    commit: boolean
  ) => void;
  statsVersion: number;
  isConverting?: boolean;
  onClearNotice: () => void;
  pauseSchedule?: PauseScheduleSummary | null;
}

export const BedCanvas: React.FC<BedCanvasProps> = ({
  elements,
  selectedId,
  settings,
  notice,
  simValue,
  onSimChange,
  onSelectElement,
  onKeepHistory,
  onTransformChange,
  onRequestCrop,
  activeTab,
  activeConvKey,
  onSelectConvKey,
  onConvValueChange,
  statsVersion,
  isConverting,
  onClearNotice,
  pauseSchedule,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  // Latest refs so pointer/canvas handlers avoid stale closures and never lag React
  const elementsRef = useRef(elements);
  const selectedIdRef = useRef(selectedId);
  const settingsRef = useRef(settings);
  const simRef = useRef(simValue);
  elementsRef.current = elements;
  selectedIdRef.current = selectedId;
  settingsRef.current = settings;
  simRef.current = simValue;

  // Bed view zoom/pan state (direct CSS transform for 60fps zero-lag gestures)
  const viewStateRef = useRef({ z: 1, tx: 0, ty: 0 });
  const panPtsRef = useRef<Map<number, [number, number]>>(new Map());

  // Element drag/resize/pinch state
  const elTouchRef = useRef<Map<number, [number, number]>>(new Map());
  const pinchRef = useRef<{ d: number; a: number; w: number; r: number } | null>(null);
  const dragRef = useRef<{
    size?: boolean;
    d?: number;
    w?: number;
    dx?: number;
    dy?: number;
    kept?: boolean;
  } | null>(null);

  const [locked, setLocked] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 760 : false
  );
  const [stats, setStats] = useState({ drawLenMm: 0, strokeCount: 0, estMinutes: 0 });
  const [zoomDisplay, setZoomDisplay] = useState(1);

  const selectedEl = elements.find((e) => e.id === selectedId) || null;
  const isImageSelectedOnElements = !!(selectedEl && selectedEl.img && activeTab === 'elements');

  const applyViewTransform = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const { z, tx, ty } = viewStateRef.current;
    cv.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
    setZoomDisplay(z);
  }, []);

  const panBed = useCallback(
    (dx: number, dy: number) => {
      const view = viewRef.current;
      if (!view) return;
      const st = viewStateRef.current;
      st.tx = Math.min(0, Math.max(view.clientWidth * (1 - st.z), st.tx + dx));
      st.ty = Math.min(0, Math.max(view.clientHeight * (1 - st.z), st.ty + dy));
      applyViewTransform();
    },
    [applyViewTransform]
  );

  const zoomBed = useCallback(
    (nextZ: number, px?: number, py?: number) => {
      const view = viewRef.current;
      if (!view) return;
      const st = viewStateRef.current;
      const cx = px ?? view.clientWidth / 2;
      const cy = py ?? view.clientHeight / 2;
      const clamped = Math.max(1, Math.min(6, nextZ));
      st.tx = cx - ((cx - st.tx) * clamped) / st.z;
      st.ty = cy - ((cy - st.ty) * clamped) / st.z;
      st.z = clamped;
      panBed(0, 0);
    },
    [panBed]
  );

  const renderFrame = useCallback(() => {
    rafRef.current = 0;
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const curSettings = settingsRef.current;
    const curEls = elementsRef.current;
    const curSelId = selectedIdRef.current;
    const sim = simRef.current;

    // 1536×1536 internal buffer (scale 6 = 256mm * 6px/mm) for razor-sharp rendering
    ctx.setTransform(6, 0, 0, -6, 0, 1536);
    ctx.clearRect(0, 0, 256, 256);

    const ox = parseNum(curSettings.ox) || 0;
    const oy = parseNum(curSettings.oy) || 0;
    const [bw, bh] = getBedSize(curSettings);

    // Non-printable margin backdrop (soft rose tint matching the original red-zone language)
    ctx.fillStyle = '#fae2e0';
    ctx.fillRect(0, 0, 256, 256);

    // Valid reachable print area
    const a = Math.max(0, ox);
    const b = Math.max(0, oy);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(
      a,
      b,
      Math.max(0, Math.min(bw, bw + ox) - a),
      Math.max(0, Math.min(bh, bh + oy) - b)
    );

    // Centauri Carbon purge chute red exclusion zone
    ctx.fillStyle = '#f8d0cc';
    ctx.fillRect(246 + ox, oy, 10, 20);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 0.25;
    ctx.strokeRect(246 + ox, oy, 10, 20);

    // 10mm drafting grid
    ctx.lineWidth = 0.16;
    ctx.strokeStyle = '#dce5f0';
    ctx.beginPath();
    for (let i = 0; i <= 256; i += 10) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
    }
    ctx.stroke();

    // 50mm major grid lines
    ctx.lineWidth = 0.25;
    ctx.strokeStyle = '#c5d2e2';
    ctx.beginPath();
    for (let i = 50; i <= 250; i += 50) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
    }
    ctx.stroke();

    // Ruler labels
    ctx.save();
    ctx.setTransform(6, 0, 0, 6, 0, 0);
    ctx.fillStyle = '#5c6b7e';
    ctx.font = '5px "JetBrains Mono", monospace';
    ctx.direction = 'ltr';
    for (let i = 50; i <= 250; i += 50) {
      const xPos = i === 250 ? i - 17 : i - 4;
      ctx.fillText(String(i), xPos, 253);
      ctx.fillText(String(i), 1.5, 256 - i + 1.5);
    }
    ctx.restore();

    // Paper sheet & safe margin box
    const px = parseNum(curSettings.px) || 0;
    const py = parseNum(curSettings.py) || 0;
    const pw = parseNum(curSettings.pw) || 210;
    const ph = parseNum(curSettings.ph) || 148;
    const mg = parseNum(curSettings.mg) || 0;

    ctx.lineWidth = 0.65;
    ctx.strokeStyle = '#d97706';
    ctx.strokeRect(px, py, pw, ph);

    ctx.lineWidth = 0.25;
    ctx.setLineDash([3, 2.5]);
    ctx.strokeStyle = '#d97706';
    ctx.strokeRect(px + mg, py + mg, Math.max(0, pw - 2 * mg), Math.max(0, ph - 2 * mg));
    ctx.setLineDash([]);

    const strokeLine = (l: Array<[number, number]>, color: string, width: number) => {
      if (l.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(l[0][0], l[0][1]);
      for (let i = 1; i < l.length; i++) {
        ctx.lineTo(l[i][0], l[i][1]);
      }
      ctx.stroke();
    };

    for (const el of curEls) {
      if (el.hide) continue;
      const g = computeElementGroups(el, curSettings);
      const isSelected = el.id === curSelId;
      if (sim === 1000) {
        const allGroups = g.main.concat(g.reps);
        for (const group of allGroups) {
          for (const l of group) {
            const wt = Math.max(0, Math.min(2, (l.wt || 2) - 1));
            const color =
              el.img && el.cv?.mode === 'gray'
                ? `rgba(28,38,51,${[0.35, 0.55, 0.78][wt]})`
                : isSelected
                  ? '#1d5bc6'
                  : '#14202e';
            strokeLine(l, color, l.pen || 0.5);
          }
        }
      }

      if (isSelected) {
        const hw = el.hw || 0;
        const hh = el.hh || 0;
        ctx.lineWidth = 0.35;
        ctx.strokeStyle = '#1d5bc6';
        ctx.setLineDash([2, 1.5]);
        ctx.strokeRect(el.x - hw, el.y - hh, hw * 2, hh * 2);
        ctx.setLineDash([]);

        // Resize handle at bottom-right corner
        ctx.fillStyle = el.lock ? '#64748b' : '#1d5bc6';
        ctx.fillRect(el.x + hw - 3, el.y - hh - 3, 6, 6);

        // Border IDs when custom border selection is active
        if (el.bsel === 'custom') {
          ctx.save();
          ctx.setTransform(6, 0, 0, 6, 0, 0);
          ctx.font = 'bold 5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#b91c1c';
          ctx.direction = 'ltr';
          computeLocalPaths(el, curSettings)
            .filter((l) => l.k === 'b')
            .slice(0, 200)
            .forEach((l) => {
              if (l.length) {
                ctx.fillText(String(l.bi || ''), l[0][0] + el.x, 256 - l[0][1] - el.y);
              }
            });
          ctx.restore();
        }
      }
    }

    if (sim < 1000) {
      const ordered = optimizePaths(curEls, curSettings);
      const count = Math.round((ordered.length * sim) / 1000);
      for (let i = 0; i < count; i++) {
        strokeLine(ordered[i], i === count - 1 ? '#dc2626' : '#14202e', ordered[i].pen || 0.5);
      }
    }
  }, []);

  const scheduleDraw = useCallback(() => {
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(renderFrame);
    }
  }, [renderFrame]);

  useEffect(() => {
    scheduleDraw();
  }, [elements, selectedId, settings, simValue, statsVersion, scheduleDraw]);

  useEffect(() => {
    setStats(computeDrawingStats(elements, settings));
  }, [elements, settings, statsVersion]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const pointerToBed = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 256, 256 - ((e.clientY - r.top) / r.height) * 256];
  };

  const twoFingerMeasure = (map: Map<number, [number, number]>) => {
    const [a, b] = [...map.values()];
    return [
      Math.hypot(b[0] - a[0], b[1] - a[1]),
      (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
    ];
  };

  const oyVal = parseNum(settings.oy);
  const oyWarning =
    !Number.isNaN(oyVal) && oyVal > 0
      ? `الأحمر اللي تحت سببه إن offset القلم Y = +${oyVal} (موجب). القلم قدّام النوزل فلازم يكون بالسالب: راجعه في الإعدادات ← القلم أو أعد معايرة 2.`
      : '';

  const activeConvDef = CONV_CONTROLS.find((c) => c.key === activeConvKey) || CONV_CONTROLS[4];
  const isGrayMode = selectedEl?.cv?.mode === 'gray';
  const visibleConvControls = CONV_CONTROLS.filter((c) => !c.grayOnly || isGrayMode);

  return (
    <section
      aria-label="مساحة البيد"
      className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2.5 px-2.5 py-2 md:gap-3 md:p-5"
    >
      {/* Compact Canvas Toolbar */}
      <div className="flex w-full max-w-[min(100%,calc(100vh-215px))] flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLocked((v) => !v)}
            aria-label={locked ? 'الوضع الحالي تحريك البيد، اضغط للتحكم في الرسمة' : 'الوضع الحالي تحريك الرسمة، اضغط للتحكم في البيد'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer min-h-[34px] md:hidden ${
              locked
                ? 'border-slate-300 bg-white text-slate-800'
                : 'border-blue-600 bg-blue-50 text-blue-800'
            }`}
          >
            {locked ? (
              <>
                <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                <span>البيد</span>
              </>
            ) : (
              <>
                <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>الرسمة</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => zoomBed(viewStateRef.current.z * 1.35)}
            aria-label="تكبير البيد"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-700 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBed(viewStateRef.current.z / 1.35)}
            aria-label="تصغير البيد"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-700 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBed(1)}
            aria-label="إعادة ضبط الزوم"
            className="inline-flex h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 cursor-pointer font-mono tabular-nums"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{Math.round(zoomDisplay * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={onRequestCrop}
            disabled={!selectedEl?.img}
            aria-label="قص الصورة المختارة"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Crop className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">قص</span>
          </button>
        </div>

        <div className="hidden items-center gap-2 text-xs text-slate-600 md:flex">
          {isConverting && <span className="text-blue-700 font-medium">جاري المعالجة…</span>}
          {elements.length > 0 ? (
            <span dir="rtl" className="inline-flex items-center gap-1.5">
              <span>
                <bdi className="font-mono tabular-nums font-medium text-slate-800">
                  {elements.filter((e) => !e.hide).length}
                </bdi>{' '}
                عنصر
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <bdi className="font-mono tabular-nums font-medium text-slate-800">
                  {(stats.drawLenMm / 1000).toFixed(2)}
                </bdi>{' '}
                م
              </span>
              <span aria-hidden="true">·</span>
              <span>
                حوالي{' '}
                <bdi className="font-mono tabular-nums font-medium text-slate-800">
                  {stats.estMinutes}
                </bdi>{' '}
                د
              </span>
              {estimatePauseCount(stats.drawLenMm, parseNum(settings.pauseMm || '0') || 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-medium">
                    <bdi className="font-mono tabular-nums">
                      {pauseSchedule?.pauses.length ||
                        estimatePauseCount(stats.drawLenMm, parseNum(settings.pauseMm || '0') || 0)}
                    </bdi>{' '}
                    توقف
                    {pauseSchedule && pauseSchedule.pauses.length > 0 && (
                      <span className="font-normal">
                        {' '}
                        ({pauseSchedule.pauses.length === 1 ? 'عند' : 'أولهم'} ~
                        {formatDurationArabic(pauseSchedule.pauses[0].atSec)})
                      </span>
                    )}
                  </span>
                </>
              )}
            </span>
          ) : (
            <span className="text-slate-500">البيد 256×256 مم · المنطقة الحمراء محظورة</span>
          )}
        </div>
      </div>

      {/* Canvas Deck (with mobile vertical sliders flanking bed when useful) */}
      <div className="flex w-full items-center justify-center gap-2 md:flex-1 md:gap-0" dir="ltr">
        {/* Left Vertical Order Scrubber (Mobile) */}
        <VerticalSlider
          label="ترتيب"
          value={simValue}
          min={0}
          max={1000}
          step={10}
          formatValue={(v) => `${Math.round(v / 10)}%`}
          fillClass="bg-blue-600/30"
          thumbClass="bg-blue-700"
          ariaLabel="معاينة ترتيب الرسم"
          incAriaLabel="زيادة معاينة ترتيب الرسم"
          decAriaLabel="تقليل معاينة ترتيب الرسم"
          testId="mobile-sim-slider"
          onChange={onSimChange}
        />

        {/* Interactive Bed Viewport */}
        <div
          ref={viewRef}
          onPointerDown={(e) => {
            if (!locked && window.innerWidth > 760) return;
            if (!locked) return;
            panPtsRef.current.set(e.pointerId, [e.clientX, e.clientY]);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const p = panPtsRef.current.get(e.pointerId);
            if (!p) return;
            const q: [number, number] = [e.clientX, e.clientY];
            const other = [...panPtsRef.current].find(([id]) => id !== e.pointerId);
            if (other) {
              const b = other[1];
              const rect = viewRef.current!.getBoundingClientRect();
              const distNew = Math.hypot(q[0] - b[0], q[1] - b[1]);
              const distOld = Math.hypot(p[0] - b[0], p[1] - b[1]) || 1;
              zoomBed(
                viewStateRef.current.z * (distNew / distOld),
                (q[0] + b[0]) / 2 - rect.left,
                (q[1] + b[1]) / 2 - rect.top
              );
            } else {
              panBed(q[0] - p[0], q[1] - p[1]);
            }
            panPtsRef.current.set(e.pointerId, q);
          }}
          onPointerUp={(e) => panPtsRef.current.delete(e.pointerId)}
          onPointerCancel={(e) => panPtsRef.current.delete(e.pointerId)}
          onWheel={(e) => {
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            const rect = viewRef.current!.getBoundingClientRect();
            const factor = e.deltaY < 0 ? 1.15 : 0.87;
            zoomBed(viewStateRef.current.z * factor, e.clientX - rect.left, e.clientY - rect.top);
          }}
          className={`relative shrink-0 self-center ${
            isImageSelectedOnElements
              ? 'w-[min(calc(100vw-116px),36dvh)] h-[min(calc(100vw-116px),36dvh)]'
              : 'w-[min(calc(100vw-72px),36dvh)] h-[min(calc(100vw-72px),36dvh)]'
          } overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm touch-none md:h-auto md:w-full md:aspect-square md:max-w-[min(100%,calc(100vh-215px))]`}
        >
          <canvas
            ref={canvasRef}
            data-testid="bed-canvas"
            width={1536}
            height={1536}
            style={{ pointerEvents: locked ? 'none' : 'auto' }}
            onPointerDown={(e) => {
              const [x, y] = pointerToBed(e);
              elTouchRef.current.set(e.pointerId, [x, y]);
              if (elTouchRef.current.size === 2) {
                dragRef.current = null;
                const sel = elementsRef.current.find((o) => o.id === selectedIdRef.current);
                if (sel && !sel.lock) {
                  onKeepHistory();
                  const [d, a] = twoFingerMeasure(elTouchRef.current);
                  pinchRef.current = { d, a, w: sel.w, r: sel.rot };
                }
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);

              const curSel = elementsRef.current.find((o) => o.id === selectedIdRef.current);
              if (
                curSel &&
                !curSel.lock &&
                !curSel.hide &&
                Math.hypot(x - curSel.x - (curSel.hw || 0), y - curSel.y + (curSel.hh || 0)) <
                  (e.pointerType === 'touch' ? 14 : 8)
              ) {
                dragRef.current = {
                  size: true,
                  d: Math.hypot(curSel.hw || 1, curSel.hh || 1),
                  w: curSel.w,
                };
                return;
              }

              const hit = [...elementsRef.current]
                .reverse()
                .find(
                  (o) =>
                    !o.hide &&
                    Math.abs(x - o.x) <= (o.hw || 0) + 2 &&
                    Math.abs(y - o.y) <= (o.hh || 0) + 2
                );
              onSelectElement(hit ? hit.id : null);
              if (hit && !hit.lock) {
                dragRef.current = { dx: x - hit.x, dy: y - hit.y };
              } else {
                dragRef.current = null;
              }
            }}
            onPointerMove={(e) => {
              if (elTouchRef.current.has(e.pointerId)) {
                elTouchRef.current.set(e.pointerId, pointerToBed(e));
              }
              const sel = elementsRef.current.find((o) => o.id === selectedIdRef.current);
              if (pinchRef.current && elTouchRef.current.size === 2 && sel) {
                const [d, a] = twoFingerMeasure(elTouchRef.current);
                sel.w = Math.max(5, Math.min(400, (pinchRef.current.w * d) / (pinchRef.current.d || 1)));
                sel.rot = Math.round(pinchRef.current.r + (((a - pinchRef.current.a + 540) % 360) - 180));
                sel.c = null;
                scheduleDraw();
                onTransformChange();
                return;
              }
              const dr = dragRef.current;
              if (!dr || !sel) return;
              const [x, y] = pointerToBed(e);
              if (!dr.kept) {
                onKeepHistory();
                dr.kept = true;
              }
              const snapStep = parseNum(settingsRef.current.snap) || 0;
              const snap = (v: number) => (snapStep > 0 ? Math.round(v / snapStep) * snapStep : v);
              if (dr.size) {
                const newDist = Math.hypot(x - sel.x, y - sel.y);
                sel.w = Math.max(5, Math.min(400, ((dr.w || sel.w) * newDist) / (dr.d || 1)));
                sel.c = null;
              } else {
                sel.x = snap(x - (dr.dx || 0));
                sel.y = snap(y - (dr.dy || 0));
              }
              scheduleDraw();
              onTransformChange();
            }}
            onPointerUp={(e) => {
              elTouchRef.current.delete(e.pointerId);
              pinchRef.current = null;
              dragRef.current = null;
            }}
            onPointerCancel={(e) => {
              elTouchRef.current.delete(e.pointerId);
              pinchRef.current = null;
              dragRef.current = null;
            }}
            className="block h-full w-full origin-top-left cursor-grab active:cursor-grabbing"
          />
          {elements.length === 0 && (
            <div
              dir="rtl"
              className="pointer-events-none absolute inset-0 flex items-center justify-center p-4"
            >
              <div className="rounded-xl border border-slate-200/90 bg-white/95 px-4 py-3 text-center shadow-sm backdrop-blur-sm">
                <p className="text-sm font-semibold text-slate-800">ابدأ بإضافة رسمة</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  ضيف صورة، أو ملف <bdi dir="ltr">SVG</bdi>، أو نص، أو شكل
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Vertical Image Adjustment Slider (Mobile, only when image selected) */}
        {isImageSelectedOnElements && selectedEl?.cv && (
          <VerticalSlider
            label={activeConvDef.shortLabel}
            value={selectedEl.cv[activeConvKey]}
            min={activeConvDef.min}
            max={activeConvDef.max}
            step={activeConvDef.step}
            formatValue={(v) => String(v)}
            fillClass="bg-slate-800/25"
            thumbClass="bg-slate-900"
            ariaLabel={activeConvDef.label}
            incAriaLabel={`زيادة ${activeConvDef.label}`}
            decAriaLabel={`تقليل ${activeConvDef.label}`}
            testId="mobile-conv-slider"
            onDragStart={onKeepHistory}
            onChange={(val) => onConvValueChange(activeConvKey, val, true)}
          />
        )}
      </div>

      {/* Mobile Image Adjustment Chips */}
      {isImageSelectedOnElements && (
        <div className="flex w-full gap-1.5 overflow-x-auto pb-0.5 md:hidden">
          {visibleConvControls.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => onSelectConvKey(c.key)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer min-h-[34px] ${
                c.key === activeConvKey
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {c.shortLabel}
            </button>
          ))}
        </div>
      )}

      {/* Desktop Stroke Order Simulation Scrubber */}
      <div className="hidden w-full max-w-[min(100%,calc(100vh-215px))] items-center gap-3 md:flex">
        <label htmlFor="sim-slider" className="shrink-0 text-xs font-medium text-slate-600">
          معاينة ترتيب الرسم
        </label>
        <input
          id="sim-slider"
          type="range"
          min={0}
          max={1000}
          step={10}
          value={simValue}
          onChange={(e) => onSimChange(Number(e.target.value))}
          className="flex-1 accent-blue-700 cursor-pointer"
        />
        <span className="w-10 text-left text-xs font-mono tabular-nums text-slate-700">
          {Math.round(simValue / 10)}%
        </span>
      </div>

      {/* Validation / Status Notice */}
      {(notice || oyWarning) && (
        <div
          role={notice?.type === 'error' || oyWarning ? 'alert' : 'status'}
          className={`flex w-full max-w-[min(100%,calc(100vh-215px))] items-start justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-pre-line ${
            notice?.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : notice?.type === 'info'
                ? 'border-blue-200 bg-blue-50 text-blue-900'
                : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span className="leading-relaxed">{notice?.text || oyWarning}</span>
          {notice && (
            <button
              type="button"
              onClick={onClearNotice}
              aria-label="إخفاء الرسالة"
              className="shrink-0 text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              ×
            </button>
          )}
        </div>
      )}
    </section>
  );
};

interface VerticalSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  fillClass: string;
  thumbClass: string;
  ariaLabel: string;
  incAriaLabel: string;
  decAriaLabel: string;
  testId: string;
  onChange: (value: number) => void;
  onDragStart?: () => void;
}

const VerticalSlider: React.FC<VerticalSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  formatValue,
  fillClass,
  thumbClass,
  ariaLabel,
  incAriaLabel,
  decAriaLabel,
  testId,
  onChange,
  onDragStart,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<number | null>(null);
  const lastValueRef = useRef<number>(value);

  useEffect(() => {
    lastValueRef.current = value;
  }, [value]);

  const ratio = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  const percent = ratio * 100;

  const commitFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = verticalPointerToValue(clientY, rect.top, rect.height, min, max, step);
    if (next !== lastValueRef.current) {
      lastValueRef.current = next;
      onChange(next);
    }
  };

  const bump = (direction: 1 | -1) => {
    const next = clampAndSnap(value + direction * step, min, max, step);
    if (next !== value) {
      onDragStart?.();
      lastValueRef.current = next;
      onChange(next);
    }
  };

  return (
    <div className="flex w-10 shrink-0 flex-col items-center gap-1 self-stretch py-0.5 md:hidden">
      <span className="w-full text-center text-[9.5px] font-medium leading-tight text-slate-600 truncate">
        {label}
      </span>
      <button
        type="button"
        onClick={() => bump(1)}
        disabled={value >= max}
        aria-label={incAriaLabel}
        className="flex h-8 w-full items-center justify-center rounded-md border border-slate-200 bg-white text-base font-medium leading-none text-slate-700 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
      >
        +
      </button>
      <div
        ref={trackRef}
        data-testid={testId}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formatValue(value)}
        onPointerDown={(e) => {
          e.preventDefault();
          draggingRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          onDragStart?.();
          commitFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current !== e.pointerId) return;
          e.preventDefault();
          commitFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          if (draggingRef.current === e.pointerId) {
            draggingRef.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (draggingRef.current === e.pointerId) {
            draggingRef.current = null;
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            bump(1);
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            bump(-1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            onDragStart?.();
            onChange(min);
          } else if (e.key === 'End') {
            e.preventDefault();
            onDragStart?.();
            onChange(max);
          }
        }}
        className="relative flex w-8 flex-1 min-h-[76px] items-center justify-center rounded-md border border-slate-200/80 bg-slate-100 overflow-hidden touch-none select-none cursor-ns-resize focus:outline-none focus:ring-2 focus:ring-blue-600/40"
      >
        <div
          className={`pointer-events-none absolute bottom-0 left-0 right-0 ${fillClass}`}
          style={{ height: `${percent}%` }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1 right-1 h-1 -translate-y-1/2 rounded-sm ${thumbClass} shadow-sm`}
          style={{ bottom: `calc(${percent}% - 2px)` }}
        />
        <span className="pointer-events-none relative z-10 rounded bg-white/85 px-0.5 text-[9px] font-mono font-semibold tabular-nums leading-tight text-slate-900">
          {formatValue(value)}
        </span>
      </div>
      <button
        type="button"
        onClick={() => bump(-1)}
        disabled={value <= min}
        aria-label={decAriaLabel}
        className="flex h-8 w-full items-center justify-center rounded-md border border-slate-200 bg-white text-base font-medium leading-none text-slate-700 active:bg-slate-100 disabled:opacity-40 cursor-pointer"
      >
        −
      </button>
    </div>
  );
};
