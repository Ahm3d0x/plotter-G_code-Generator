import React, { useMemo, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, PenTool } from 'lucide-react';
import type { PlotTextStyle, TextAlignMode, TextStrokeMode } from '../types/plotter';
import {
  PLOT_FONTS,
  ensurePlotFontLoaded,
  getPlotFont,
  suggestFontForText,
  type FontStyleTag,
} from '../core/fonts';
import { wrapTextLines } from '../core/textSkeleton';

interface TextDesignerProps {
  value: PlotTextStyle;
  onChange: (next: PlotTextStyle) => void;
  submitLabel?: string;
  onSubmit?: () => void;
  busy?: boolean;
  defaultDetailsOpen?: boolean;
}

const STYLE_FILTERS: Array<['all' | FontStyleTag, string]> = [
  ['all', 'كل الأشكال'],
  ['ballpoint', 'قلم جاف رفيع'],
  ['hand', 'خط يد'],
  ['naskh', 'نسخ'],
  ['ruqaa', 'رقعة'],
  ['gift', 'هدايا وفني'],
  ['modern', 'حديث/فخم'],
];

export const TextDesigner: React.FC<TextDesignerProps> = ({
  value,
  onChange,
  submitLabel,
  onSubmit,
  busy = false,
  defaultDetailsOpen = false,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | 'ar' | 'en'>('all');
  const [catFilter, setCatFilter] = useState<'all' | FontStyleTag>('all');

  const activeFont = getPlotFont(value.fontId);
  const strokeMode: TextStrokeMode = value.strokeMode || activeFont.recommendedMode || 'single';
  const wrapCols = value.wrapCols ?? 48;

  const filteredFonts = useMemo(
    () =>
      PLOT_FONTS.filter((f) => {
        if (langFilter !== 'all' && f.lang !== langFilter) return false;
        if (catFilter !== 'all' && f.category !== catFilter) return false;
        return true;
      }),
    [langFilter, catFilter]
  );

  const arCount = useMemo(() => PLOT_FONTS.filter((f) => f.lang === 'ar').length, []);
  const enCount = useMemo(() => PLOT_FONTS.filter((f) => f.lang === 'en').length, []);

  const hasArabic = /[\u0600-\u06ff]/.test(value.text || activeFont.sample);
  const previewText = value.text.trim() || activeFont.sample;
  const effectiveWeight: 300 | 400 | 700 =
    strokeMode === 'single' && activeFont.hasLight
      ? 300
      : value.weight === 700 && activeFont.hasBold
        ? 700
        : value.weight === 300 && activeFont.hasLight
          ? 300
          : 400;

  const wrappedRows = useMemo(
    () => (value.text.trim() ? wrapTextLines(value.text, wrapCols) : []),
    [value.text, wrapCols]
  );

  const update = (patch: Partial<PlotTextStyle>) => {
    onChange({ ...value, ...patch });
  };

  const handleSelectFont = (fontId: string) => {
    const def = getPlotFont(fontId);
    const nextMode = def.recommendedMode;
    const nextWeight: 300 | 400 | 700 =
      nextMode === 'single' && def.hasLight
        ? 300
        : value.weight === 700 && def.hasBold
          ? 700
          : 400;
    void ensurePlotFontLoaded(fontId, nextWeight, value.italic);
    update({
      fontId,
      weight: nextWeight,
      strokeMode: nextMode,
      align: def.lang === 'ar' ? (value.align === 'left' ? 'right' : value.align) : value.align === 'right' ? 'left' : value.align,
    });
  };

  const handleTextChange = (text: string) => {
    const suggested =
      value.text.trim().length === 0 ? suggestFontForText(text, value.fontId) : value.fontId;
    const nextFont = getPlotFont(suggested);
    const nextAlign: TextAlignMode =
      suggested !== value.fontId
        ? nextFont.lang === 'ar'
          ? 'right'
          : 'left'
        : value.align;
    update({
      text,
      fontId: suggested,
      align: nextAlign,
      strokeMode: value.strokeMode || nextFont.recommendedMode,
    });
  };

  return (
    <div className="space-y-3">
      {/* Multi-line & Long-Paragraph Text Input */}
      <div>
        <textarea
          rows={4}
          value={value.text}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="اكتب جملة، اسم، أو فقرة طويلة / مذكرة كاملة (هيتم تقسيم السطور تلقائياً للورقة)..."
          aria-label="نص لإضافته للرسمة"
          dir="auto"
          className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
        />
        {value.text.trim().length > 0 && (
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {value.text.trim().length} حرف · {wrappedRows.filter(Boolean).length} سطر
            </span>
            <span>{wrapCols > 0 ? `التفاف كل ~${wrapCols} حرف` : 'التفاف يدوي فقط'}</span>
          </div>
        )}
      </div>

      {/* Pen Drawing Mode Toggle (Single Ballpoint Line vs Outline Contour) */}
      <div className="space-y-1">
        <div className="text-[11px] font-semibold text-slate-600">طريقة الرسم بالقلم:</div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => update({ strokeMode: 'single', strokePx: 0 })}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              strokeMode === 'single'
                ? 'bg-white text-blue-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>قلم جاف مفرد (رفيع)</span>
          </button>
          <button
            type="button"
            onClick={() => update({ strokeMode: 'outline' })}
            className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              strokeMode === 'outline'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            تحديد خارجي (عناوين)
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div
        dir={hasArabic ? 'rtl' : 'ltr'}
        className="min-h-[68px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
      >
        <div
          className="max-h-28 overflow-y-auto break-words text-slate-900"
          style={{
            fontFamily: `"${activeFont.family}", "Noto Naskh Arabic", "Tajawal", sans-serif`,
            fontSize: value.text.length > 90 ? '15px' : '23px',
            fontWeight: effectiveWeight,
            fontStyle: value.italic || activeFont.id === 'ballpoint-script' ? 'italic' : 'normal',
            lineHeight: value.lineHeight,
            letterSpacing: value.letterGap ? `${value.letterGap * 0.15}px` : undefined,
            textAlign: value.align,
            WebkitTextStroke:
              strokeMode === 'outline' && value.strokePx > 0
                ? `${(value.strokePx * 0.18).toFixed(2)}px #0f172a`
                : undefined,
            whiteSpace: 'pre-line',
          }}
        >
          {wrappedRows.length > 0 ? wrappedRows.slice(0, 6).join('\n') : previewText}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-1 text-[11px] text-slate-500">
          <span className="font-medium text-slate-700">{activeFont.label}</span>
          <span>
            {activeFont.vectorSingleLine && strokeMode === 'single'
              ? 'مسار واحد نقي (قلم جاف)'
              : activeFont.styleLabel}
          </span>
        </div>
      </div>

      {/* Language + Style Filters */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ['all', `الكل (${PLOT_FONTS.length})`],
              ['ar', `عربي (${arCount})`],
              ['en', `إنجليزي (${enCount})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setLangFilter(k)}
              className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                langFilter === k
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          {STYLE_FILTERS.map(([tag, label]) => (
            <button
              key={tag}
              type="button"
              onClick={() => setCatFilter(tag)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                catFilter === tag
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Offline Font Gallery */}
      <div
        role="listbox"
        aria-label="اختيار نوع الخط"
        className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pl-0.5 sm:grid-cols-2 md:grid-cols-1"
      >
        {filteredFonts.map((f) => {
          const isActive = f.id === value.fontId;
          return (
            <button
              key={f.id}
              type="button"
              role="option"
              aria-selected={isActive}
              onClick={() => handleSelectFont(f.id)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer min-h-[48px] ${
                isActive
                  ? 'border-blue-600 bg-blue-50/80 text-blue-950'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <span className="min-w-0 shrink-0 text-right">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span>{f.label}</span>
                  {f.vectorSingleLine && (
                    <span className="rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-800">
                      مفرد
                    </span>
                  )}
                </span>
                <span className="block text-[10px] text-slate-500">{f.styleLabel}</span>
              </span>
              <span
                dir={f.lang === 'ar' ? 'rtl' : 'ltr'}
                className="min-w-0 truncate text-base text-slate-900"
                style={{
                  fontFamily: `"${f.family}", sans-serif`,
                  fontWeight: f.hasLight ? 300 : 400,
                  fontStyle: f.id === 'ballpoint-script' ? 'italic' : 'normal',
                }}
              >
                {f.sample}
              </span>
            </button>
          );
        })}
        {filteredFonts.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-4 text-center text-xs text-slate-500">
            مفيش خطوط مطابقة للفلتر ده — جرّب «كل الأشكال».
          </div>
        )}
      </div>

      {/* Detailed Typography & Long-Paragraph Controls */}
      <details
        open={defaultDetailsOpen}
        className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1"
      >
        <summary className="cursor-pointer py-2 text-xs font-semibold text-slate-800 select-none">
          تحكم الخط والسطور (الالتفاف التلقائي، الوزن، التباعد، المحاذاة)
        </summary>
        <div className="space-y-3 pb-3 pt-1">
          {/* Style toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFont.hasLight && (
              <button
                type="button"
                onClick={() => update({ weight: 300 })}
                className={`inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] ${
                  effectiveWeight === 300
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                رفيع
              </button>
            )}
            <button
              type="button"
              onClick={() => update({ weight: 400 })}
              className={`inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] ${
                effectiveWeight === 400
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              عادي
            </button>
            <button
              type="button"
              disabled={!activeFont.hasBold}
              onClick={() => update({ weight: value.weight === 700 ? 400 : 700 })}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] disabled:opacity-40 ${
                effectiveWeight === 700
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Bold className="h-3.5 w-3.5" aria-hidden="true" />
              <span>عريض</span>
            </button>
            <button
              type="button"
              onClick={() => update({ italic: !value.italic })}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] ${
                value.italic
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Italic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مائل</span>
            </button>
            <div className="mr-auto flex overflow-hidden rounded-lg border border-slate-200 bg-white">
              {(
                [
                  ['right', AlignRight, 'محاذاة يمين'],
                  ['center', AlignCenter, 'محاذاة وسط'],
                  ['left', AlignLeft, 'محاذاة شمال'],
                ] as Array<[TextAlignMode, typeof AlignRight, string]>
              ).map(([alignKey, Icon, label]) => (
                <button
                  key={alignKey}
                  type="button"
                  aria-label={label}
                  onClick={() => update({ align: alignKey })}
                  className={`inline-flex h-9 w-9 items-center justify-center cursor-pointer ${
                    value.align === alignKey
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {/* Auto line wrap for large amounts of text */}
          <SliderRow
            id="txt-wrap"
            label="الالتفاف التلقائي للسطور (0 = يدوي)"
            value={wrapCols}
            min={0}
            max={90}
            step={2}
            unit=" حرف"
            onChange={(v) => update({ wrapCols: v })}
          />

          {/* Stroke thickness boost (outline mode only) */}
          {strokeMode === 'outline' && (
            <SliderRow
              id="txt-stroke"
              label="سُمك وتقل إضافي"
              value={value.strokePx}
              min={0}
              max={12}
              step={1}
              unit="px"
              onChange={(v) => update({ strokePx: v })}
            />
          )}

          {/* Letter spacing */}
          <SliderRow
            id="txt-gap"
            label="المسافة بين الحروف"
            value={value.letterGap}
            min={-2}
            max={16}
            step={1}
            unit=""
            onChange={(v) => update({ letterGap: v })}
          />

          {/* Line height */}
          <SliderRow
            id="txt-lh"
            label="المسافة بين السطور"
            value={value.lineHeight}
            min={0.9}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => update({ lineHeight: Number(v.toFixed(2)) })}
          />
        </div>
      </details>

      {onSubmit && submitLabel && (
        <button
          type="button"
          onClick={onSubmit}
          disabled={!value.text.trim() || busy}
          className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-45 cursor-pointer min-h-[44px]"
        >
          {busy ? 'جارٍ تحويل الخط...' : submitLabel}
        </button>
      )}
    </div>
  );
};

const SliderRow: React.FC<{
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}> = ({ id, label, value, min, max, step, unit, onChange }) => (
  <div>
    <div className="flex items-center justify-between text-xs">
      <label htmlFor={id} className="font-medium text-slate-700">
        {label}
      </label>
      <output className="font-mono tabular-nums font-semibold text-slate-900">
        {value}
        {unit}
      </output>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="mt-1 w-full accent-blue-700 cursor-pointer"
    />
  </div>
);
