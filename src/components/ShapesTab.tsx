import React, { useState } from 'react';
import { Frame, Plus, RefreshCw } from 'lucide-react';
import type { PlotElement, PlotSettings, ShapeType } from '../types/plotter';
import { parseNum } from '../core/geometry';

interface ShapesTabProps {
  selectedElement: PlotElement | null;
  settings: PlotSettings;
  onAddShape: (
    type: ShapeType,
    label: string,
    w: number,
    h: number,
    r: number,
    n: number,
    d: number,
    updateSelected: boolean
  ) => void;
}

const SHAPE_OPTIONS: Array<{ value: ShapeType; label: string }> = [
  { value: 'frame', label: 'برواز' },
  { value: 'oval', label: 'دايرة / بيضاوي' },
  { value: 'poly', label: 'مضلع' },
  { value: 'star', label: 'نجمة' },
  { value: 'rows', label: 'سطور' },
  { value: 'grid', label: 'شبكة' },
];

export const ShapesTab: React.FC<ShapesTabProps> = ({
  selectedElement,
  settings,
  onAddShape,
}) => {
  const [type, setType] = useState<ShapeType>('frame');
  const [w, setW] = useState(80);
  const [h, setH] = useState(60);
  const [r, setR] = useState(5);
  const [n, setN] = useState(6);
  const [d, setD] = useState(0);

  const label = SHAPE_OPTIONS.find((s) => s.value === type)?.label || 'شكل';

  const handleFramePaper = () => {
    const pw = parseNum(settings.pw) || 210;
    const ph = parseNum(settings.ph) || 148;
    const mg = parseNum(settings.mg) || 5;
    setType('frame');
    onAddShape('frame', 'برواز', pw - 2 * mg, ph - 2 * mg, r, n, d, false);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5">
        {SHAPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setType(opt.value)}
            className={`rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors cursor-pointer min-h-[42px] ${
              type === opt.value
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-500'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5 border-t border-slate-100 pt-3">
        <ShapeNumRow label="العرض (مم)" value={w} onChange={setW} />
        <ShapeNumRow label="الطول (مم)" value={h} onChange={setH} />
        {(type === 'frame') && (
          <>
            <ShapeNumRow label="استدارة الأركان (مم)" value={r} onChange={setR} />
            <ShapeNumRow label="خط مزدوج بمسافة (0 = لأ)" value={d} onChange={setD} step={0.5} />
          </>
        )}
        {(type === 'poly' || type === 'star' || type === 'rows' || type === 'grid') && (
          <ShapeNumRow
            label={
              type === 'poly'
                ? 'عدد الأضلاع'
                : type === 'star'
                  ? 'عدد الرؤوس'
                  : 'عدد المسافات'
            }
            value={n}
            onChange={setN}
          />
        )}
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={() => onAddShape(type, label, w, h, r, n, d, false)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>ضيف الشكل</span>
        </button>

        <button
          type="button"
          onClick={() => onAddShape(type, label, w, h, r, n, d, true)}
          disabled={!selectedElement?.shape}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:border-blue-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer min-h-[42px]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>عدّل الشكل المختار</span>
        </button>

        <button
          type="button"
          onClick={handleFramePaper}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900 hover:bg-amber-100 cursor-pointer min-h-[42px]"
        >
          <Frame className="h-4 w-4" aria-hidden="true" />
          <span>برواز حوالين الورقة</span>
        </button>
      </div>
    </div>
  );
};

const ShapeNumRow: React.FC<{
  label: string;
  value: number;
  step?: number;
  onChange: (val: number) => void;
}> = ({ label, value, step = 1, onChange }) => (
  <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
    <span>{label}</span>
    <input
      type="number"
      step={step}
      value={value}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        if (!Number.isNaN(n)) onChange(n);
      }}
      className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
    />
  </label>
);
