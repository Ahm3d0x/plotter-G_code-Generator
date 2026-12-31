import React from 'react';
import { AlignCenter } from 'lucide-react';
import type { PlotSettingKey, PlotSettings } from '../types/plotter';
import { PAPER_FIELDS, PAPER_PRESETS } from '../core/profiles';
import { getBedSize, parseNum } from '../core/geometry';

interface PaperTabProps {
  settings: PlotSettings;
  onChangeSetting: (key: PlotSettingKey, value: string) => void;
  onPatchSettings: (patch: Partial<PlotSettings>) => void;
}

export const PaperTab: React.FC<PaperTabProps> = ({
  settings,
  onChangeSetting,
  onPatchSettings,
}) => {
  const centerPaper = (pwOverride?: number, phOverride?: number) => {
    const [bw, bh] = getBedSize(settings);
    const pw = pwOverride ?? (parseNum(settings.pw) || 210);
    const ph = phOverride ?? (parseNum(settings.ph) || 148);
    const oy = parseNum(settings.oy) || 0;
    const px = Math.round((bw - pw) / 2);
    const py = Math.round(Math.max(0, (bh + oy - ph) / 2));
    onPatchSettings({
      pw: String(pw),
      ph: String(ph),
      px: String(px),
      py: String(py),
    });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="paper-preset" className="block text-sm font-semibold text-slate-900">
          مقاس ورق جاهز
        </label>
        <select
          id="paper-preset"
          defaultValue=""
          onChange={(e) => {
            if (!e.target.value) return;
            const [pw, ph] = e.target.value.split(',').map(Number);
            centerPaper(pw, ph);
            e.target.value = '';
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[42px]"
        >
          <option value="">اختار مقاس...</option>
          {PAPER_PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => centerPaper()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-800 hover:bg-blue-100 cursor-pointer min-h-[42px]"
      >
        <AlignCenter className="h-4 w-4" aria-hidden="true" />
        <span>وسّط الورقة على البيد</span>
      </button>

      <div className="space-y-2.5 border-t border-slate-100 pt-3">
        {PAPER_FIELDS.map((f) => (
          <label key={f.key} className="flex items-center justify-between gap-3 text-sm text-slate-700">
            <span>{f.label}</span>
            <input
              type="number"
              step={f.step || 'any'}
              value={settings[f.key]}
              onChange={(e) => onChangeSetting(f.key, e.target.value)}
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
            />
          </label>
        ))}
      </div>
    </div>
  );
};
