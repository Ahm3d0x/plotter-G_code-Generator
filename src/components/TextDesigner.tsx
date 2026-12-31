import React, { useMemo, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic } from 'lucide-react';
import type { PlotTextStyle, TextAlignMode } from '../types/plotter';
import {
  PLOT_FONTS,
  ensurePlotFontLoaded,
  getPlotFont,
  suggestFontForText,
} from '../core/fonts';

interface TextDesignerProps {
  value: PlotTextStyle;
  onChange: (next: PlotTextStyle) => void;
  submitLabel?: string;
  onSubmit?: () => void;
  busy?: boolean;
  defaultDetailsOpen?: boolean;
}

export const TextDesigner: React.FC<TextDesignerProps> = ({
  value,
  onChange,
  submitLabel,
  onSubmit,
  busy = false,
  defaultDetailsOpen = false,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | 'ar' | 'en'>('all');

  const activeFont = getPlotFont(value.fontId);
  const filteredFonts = useMemo(
    () =>
      langFilter === 'all' ? PLOT_FONTS : PLOT_FONTS.filter((f) => f.lang === langFilter),
    [langFilter]
  );

  const hasArabic = /[\u0600-\u06ff]/.test(value.text || activeFont.sample);
  const previewText = value.text.trim() || activeFont.sample;
  const effectiveWeight = activeFont.hasBold ? value.weight : 400;

  const update = (patch: Partial<PlotTextStyle>) => {
    onChange({ ...value, ...patch });
  };

  const handleSelectFont = (fontId: string) => {
    const def = getPlotFont(fontId);
    void ensurePlotFontLoaded(fontId, def.hasBold ? value.weight : 400, value.italic);
    update({
      fontId,
      weight: def.hasBold ? value.weight : 400,
    });
  };

  const handleTextChange = (text: string) => {
    const suggested = value.text.trim().length === 0 ? suggestFontForText(text, value.fontId) : value.fontId;
    update({ text, fontId: suggested });
  };

  return (
    <div className="space-y-3">
      {/* Text input (supports multiple lines) */}
      <textarea
        rows={2}
        value={value.text}
        onChange={(e) => handleTextChange(e.target.value)}
        placeholder="اكتب جملة، اسم، أو رسالة (ممكن أكتر من سطر)..."
        aria-label="نص لإضافته للرسمة"
        dir="auto"
        className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
      />

      {/* Live Preview using actual offline font */}
      <div
        dir={hasArabic ? 'rtl' : 'ltr'}
        className="min-h-[68px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"
      >
        <div
          className="break-words text-slate-900"
          style={{
            fontFamily: `"${activeFont.family}", "IBM Plex Sans Arabic", sans-serif`,
            fontSize: '26px',
            fontWeight: effectiveWeight,
            fontStyle: value.italic ? 'italic' : 'normal',
            lineHeight: value.lineHeight,
            letterSpacing: value.letterGap ? `${value.letterGap * 0.15}px` : undefined,
            textAlign: value.align,
            WebkitTextStroke: value.strokePx > 0 ? `${(value.strokePx * 0.18).toFixed(2)}px #0f172a` : undefined,
            whiteSpace: 'pre-line',
          }}
        >
          {previewText}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>{activeFont.label}</span>
          <span>{activeFont.styleLabel}</span>
        </div>
      </div>

      {/* Font Language Filter */}
      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
        {(
          [
            ['all', 'الكل (13)'],
            ['ar', 'عربي'],
            ['en', 'إنجليزي'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setLangFilter(k)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              langFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Offline Font Gallery */}
      <div
        role="listbox"
        aria-label="اختيار نوع الخط"
        className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pl-0.5 sm:grid-cols-2 md:grid-cols-1"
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
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer min-h-[48px] ${
                isActive
                  ? 'border-blue-600 bg-blue-50/80 text-blue-950'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <span className="min-w-0 shrink-0 text-right">
                <span className="block text-xs font-semibold">{f.label}</span>
                <span className="block text-[10px] text-slate-500">{f.styleLabel}</span>
              </span>
              <span
                dir={f.lang === 'ar' ? 'rtl' : 'ltr'}
                className="min-w-0 truncate text-lg text-slate-900"
                style={{ fontFamily: `"${f.family}", sans-serif` }}
              >
                {f.sample}
              </span>
            </button>
          );
        })}
      </div>

      {/* Detailed Typography Controls */}
      <details
        open={defaultDetailsOpen}
        className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1"
      >
        <summary className="cursor-pointer py-2 text-xs font-semibold text-slate-800 select-none">
          تحكم كامل في الخط (السُمك، الوزن، التباعد، المحاذاة)
        </summary>
        <div className="space-y-3 pb-3 pt-1">
          {/* Style toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!activeFont.hasBold}
              onClick={() => update({ weight: value.weight === 700 ? 400 : 700 })}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] disabled:opacity-40 ${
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
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer min-h-[36px] ${
                value.italic
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Italic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مائل</span>
            </button>
            <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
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

          {/* Stroke thickness boost */}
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
