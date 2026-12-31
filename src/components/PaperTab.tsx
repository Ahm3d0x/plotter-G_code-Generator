import React, { useEffect, useState } from 'react';
import { AlignCenter, Check, RotateCcw, Save } from 'lucide-react';
import type { PlotSettingKey, PlotSettings } from '../types/plotter';
import {
  PAPER_FIELDS,
  PAPER_PRESETS,
  hasSettingChanges,
  pickSettingsPatch,
} from '../core/profiles';
import { getBedSize, parseNum } from '../core/geometry';

const PAPER_KEYS: PlotSettingKey[] = PAPER_FIELDS.map((f) => f.key);

interface PaperTabProps {
  profileId: string;
  profileName: string;
  settings: PlotSettings;
  onSavePaperSettings: (patch: Partial<PlotSettings>) => void;
}

export const PaperTab: React.FC<PaperTabProps> = ({
  profileId,
  profileName,
  settings,
  onSavePaperSettings,
}) => {
  const [draft, setDraft] = useState<PlotSettings>(() => ({ ...settings }));
  const [justSaved, setJustSaved] = useState(false);

  const committedPaperSig = PAPER_KEYS.map((k) => settings[k] ?? '').join('|');

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      ...pickSettingsPatch(settings, PAPER_KEYS),
      oy: settings.oy,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, committedPaperSig]);

  const isDirty = hasSettingChanges(draft, settings, PAPER_KEYS);

  const updateField = (key: PlotSettingKey, value: string) => {
    setJustSaved(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const centerPaper = (pwOverride?: number, phOverride?: number) => {
    const [bw, bh] = getBedSize(draft);
    const pw = pwOverride ?? (parseNum(draft.pw) || 210);
    const ph = phOverride ?? (parseNum(draft.ph) || 148);
    const oy = parseNum(settings.oy) || 0;
    const px = Math.round((bw - pw) / 2);
    const py = Math.round(Math.max(0, (bh + oy - ph) / 2));
    setJustSaved(false);
    setDraft((prev) => ({
      ...prev,
      pw: String(pw),
      ph: String(ph),
      px: String(px),
      py: String(py),
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePaperSettings(pickSettingsPatch(draft, PAPER_KEYS));
    setJustSaved(true);
  };

  const handleReset = () => {
    setDraft((prev) => ({ ...prev, ...pickSettingsPatch(settings, PAPER_KEYS) }));
    setJustSaved(false);
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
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
              value={draft[f.key]}
              onChange={(e) => updateField(f.key, e.target.value)}
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
            />
          </label>
        ))}
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-slate-200 bg-white px-4 pt-3 pb-4 md:-mx-5 md:px-5">
        {isDirty ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
            يوجد تعديلات غير محفوظة في «{profileName}» — اضغط حفظ لتطبيقها على الورقة.
          </p>
        ) : justSaved ? (
          <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>تم حفظ إعدادات الورقة وتطبيقها بنجاح.</span>
          </p>
        ) : null}

        <div className="flex gap-2">
          <button
            type="submit"
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer min-h-[42px] ${
              isDirty
                ? 'bg-blue-700 text-white hover:bg-blue-800 shadow-sm'
                : 'border border-slate-300 bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>حفظ إعدادات الورقة</span>
          </button>
          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="تراجع عن تعديلات الورقة"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تراجع</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
};
