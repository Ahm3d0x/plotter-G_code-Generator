import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  PenProfile,
  PlotSettingKey,
  PlotSettings,
  SettingsSubTab,
} from '../types/plotter';
import {
  formatDurationArabic,
  type PauseScheduleSummary,
} from '../core/gcode';
import {
  MOTION_FIELDS,
  PEN_FIELDS,
  PEN_PRESETS,
  PROFILE_COLORS,
} from '../core/profiles';

interface SettingsTabProps {
  subTab: SettingsSubTab;
  onSubTabChange: (t: SettingsSubTab) => void;
  profiles: PenProfile[];
  activeProfile: PenProfile;
  onChangeSetting: (key: PlotSettingKey, value: string) => void;
  onPatchSettings: (patch: Partial<PlotSettings>) => void;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, color: string, description: string, copyCurrent: boolean) => void;
  onDuplicateProfile: (id: string) => void;
  onRenameProfile: (id: string, name: string, color: string, description: string) => void;
  onDeleteProfile: (id: string) => void;
  onExportProfiles: () => void;
  onImportProfiles: (file: File) => void;
  pauseSchedule?: PauseScheduleSummary | null;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  subTab,
  onSubTabChange,
  profiles,
  activeProfile,
  onChangeSetting,
  onPatchSettings,
  onSelectProfile,
  onCreateProfile,
  onDuplicateProfile,
  onRenameProfile,
  onDeleteProfile,
  onExportProfiles,
  onImportProfiles,
  pauseSchedule,
}) => {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(PROFILE_COLORS[1]);
  const [copyCurrent, setCopyCurrent] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editColor, setEditColor] = useState(PROFILE_COLORS[0]);

  const settings = activeProfile.settings;

  const startEdit = (p: PenProfile) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditDesc(p.description || '');
    setEditColor(p.color);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    onRenameProfile(editingId, editName, editColor, editDesc);
    setEditingId(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateProfile(newName, newColor, newDesc, copyCurrent);
    setNewName('');
    setNewDesc('');
    setNewColor(PROFILE_COLORS[(profiles.length + 1) % PROFILE_COLORS.length]);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation segmented bar */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            ['pen', 'القلم'],
            ['motion', 'الحركة'],
            ['profiles', 'البروفايلات'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => onSubTabChange(k)}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-[36px] ${
              subTab === k
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Active Profile indicator line (unboxed, clean typography) */}
      {subTab !== 'profiles' && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: activeProfile.color }}
              aria-hidden="true"
            />
            <span className="truncate font-medium text-slate-700">
              يُحفظ تلقائيًا في: <strong className="text-slate-900">{activeProfile.name}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSubTabChange('profiles')}
            className="shrink-0 font-medium text-blue-700 hover:underline cursor-pointer"
          >
            تبديل
          </button>
        </div>
      )}

      {subTab === 'pen' && (
        <div className="space-y-3">
          <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
            <span>نوع القلم (تعبئة سريعة)</span>
            <select
              defaultValue=""
              onChange={(e) => {
                const preset = PEN_PRESETS.find((p) => p.id === e.target.value);
                if (preset) {
                  onPatchSettings(preset.settings);
                }
                e.target.value = '';
              }}
              className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 min-h-[38px]"
            >
              <option value="">اختار نوع القلم…</option>
              {PEN_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2.5 border-t border-slate-100 pt-2.5">
            {PEN_FIELDS.map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <label htmlFor={`set-${f.key}`} className="block text-sm text-slate-700">
                    {f.label}
                  </label>
                  {f.hint && <span className="block text-[11px] text-slate-500">{f.hint}</span>}
                </div>
                <input
                  id={`set-${f.key}`}
                  type="number"
                  step={f.step || 'any'}
                  value={settings[f.key]}
                  placeholder={f.key === 'tip' || f.key === 'oy' ? 'مطلوب' : ''}
                  onChange={(e) => onChangeSetting(f.key, e.target.value)}
                  className="w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-amber-600 focus:border-blue-600 focus:outline-none min-h-[38px]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'motion' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {MOTION_FIELDS.map((f) => (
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

          {/* Automatic Pencil / Pen Tip Check Pause */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                توقف تلقائي لمراجعة سن القلم
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                الطابعة بترفع القلم وتقف في <strong>منتصف البيد</strong> بعيد تمامًا عن الواجهة الأمامية ومنطقة التنظيف (علشان القلم الطويل ما يخبطش).
              </p>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  ['0', 'إلغاء'],
                  ['20000', '20م'],
                  ['30000', '30م'],
                  ['50000', '50م'],
                  ['80000', '80م'],
                ] as const
              ).map(([val, label]) => {
                const active = (settings.pauseMm || '0') === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeSetting('pauseMm', val)}
                    className={`rounded-lg border px-1 py-2 text-xs font-semibold cursor-pointer min-h-[36px] ${
                      active
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-500'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
              <div className="min-w-0">
                <label htmlFor="pause-mm-input" className="block">
                  كل كام مم رسم (0 = ملغي)
                </label>
                {Number(settings.pauseMm || '0') > 0 && (
                  <span className="block text-[11px] font-medium text-blue-700">
                    = كل {(Number(settings.pauseMm) / 1000).toFixed(1)} متر رسم تقريباً
                  </span>
                )}
              </div>
              <input
                id="pause-mm-input"
                type="number"
                min={0}
                step={5000}
                value={settings.pauseMm ?? '0'}
                onChange={(e) => onChangeSetting('pauseMm', e.target.value)}
                className="w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
              />
            </div>

            <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
              <span>ارتفاع الرفع وقت التوقف (مم)</span>
              <input
                type="number"
                min={5}
                max={200}
                step={5}
                value={settings.pauseZ ?? '25'}
                onChange={(e) => onChangeSetting('pauseZ', e.target.value)}
                className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
              />
            </label>

            <div className="space-y-1.5">
              <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span className="shrink-0">طريقة التوقف</span>
                <select
                  value={settings.pauseCmd || 'G4_60'}
                  onChange={(e) => onChangeSetting('pauseCmd', e.target.value)}
                  className="w-48 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
                >
                  <option value="G4_60">انتظار 60 ثانية بالمنتصف (آمن)</option>
                  <option value="G4_30">انتظار 30 ثانية بالمنتصف (آمن)</option>
                  <option value="G4_90">انتظار 90 ثانية بالمنتصف (آمن)</option>
                  <option value="G4_180">انتظار 3 دقائق بالمنتصف (آمن)</option>
                  <option value="M600">M600 (قد يحرك الرأس للأمام)</option>
                  <option value="PAUSE">PAUSE (Klipper)</option>
                  <option value="M0">M0 (قد تتجاهله الطابعة)</option>
                  <option value="M25">M25 (تتجاهله الطابعة)</option>
                </select>
              </label>
              {['M25', 'M0', 'M600', 'PAUSE'].includes((settings.pauseCmd || 'G4_60').toUpperCase()) ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800">
                  تنبيه لـ Centauri Carbon: أوامر <bdi className="font-mono">M25 / M0</bdi> غالبًا بتتجاهلها الطابعة، و<bdi className="font-mono">M600 / PAUSE</bdi> ممكن تحرك القلم ناحية القاطع أو الواجهة الأمامية. الأفضل تختار <strong>انتظار بالمنتصف</strong>.
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-slate-500">
                  الطابعة مفيهاش سماعة صوت للتنبيه — لو هتسيبها شغالة فعّل <strong>مذكّر مراجعة سن القلم (صوت + إشعار + وميض الإضاءة)</strong> من تبويب <strong>الطابعة</strong>.
                </p>
              )}
            </div>

            {Number(settings.pauseMm || '0') > 0 && pauseSchedule && pauseSchedule.drawLenMm > 0 && (
              <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-950">
                {pauseSchedule.pauses.length > 0 ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>مواعيد التوقف التقريبية ({pauseSchedule.pauses.length})</span>
                      <span className="text-blue-700">
                        الكل تقريباً <bdi className="font-mono tabular-nums">{formatDurationArabic(pauseSchedule.totalSec)}</bdi>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {pauseSchedule.pauses.slice(0, 8).map((p) => (
                        <span
                          key={p.index}
                          className="rounded border border-blue-200 bg-white px-2 py-0.5 font-medium text-blue-900"
                        >
                          توقف {p.index}: <bdi className="font-mono tabular-nums">{formatDurationArabic(p.atSec)}</bdi>
                        </span>
                      ))}
                      {pauseSchedule.pauses.length > 8 && (
                        <span className="px-1 py-0.5 text-blue-700">
                          +{pauseSchedule.pauses.length - 8} توقفات أخرى
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <span>
                    الزمن الكلي ~<strong>{formatDurationArabic(pauseSchedule.totalSec)}</strong> — طول الرسم الحالي (<bdi className="font-mono">{(pauseSchedule.drawLenMm / 1000).toFixed(1)}م</bdi>) أقل من مسافة التوقف، فمش هيقف في الملف ده.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'profiles' && (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">
            اعمل بروفايل خاص لكل قلم (سن، ضغط، ارتفاع، offset، وسرعة) وبدّل بينهم في ثانية. كل التغييرات بتتحفظ محليًا تلقائيًا بدون إنترنت.
          </p>

          {/* Profiles List */}
          <div className="space-y-2">
            {profiles.map((p) => {
              const isActive = p.id === activeProfile.id;
              const isEditing = editingId === p.id;

              if (isEditing) {
                return (
                  <form
                    key={p.id}
                    onSubmit={handleSaveEdit}
                    className="space-y-2.5 rounded-xl border border-blue-300 bg-blue-50/40 p-3"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="اسم البروفايل"
                      aria-label="اسم البروفايل"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="ملاحظة اختيارية (مثلاً: ورق كرتون 300 جم)"
                      aria-label="وصف البروفايل"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      {PROFILE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          aria-label={`اختيار لون ${c}`}
                          className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                            editColor === c ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-blue-700 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[36px]"
                      >
                        حفظ التعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[36px]"
                      >
                        إلغاء
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    isActive
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProfile(p.id)}
                      className="flex flex-1 min-w-0 items-start gap-2.5 text-right cursor-pointer"
                    >
                      <span
                        className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <span className="truncate">{p.name}</span>
                          {isActive && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-blue-700">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              نشط
                            </span>
                          )}
                        </span>
                        {p.description && (
                          <span className="mt-0.5 block text-xs text-slate-500">{p.description}</span>
                        )}
                        <span className="mt-1 block text-[11px] text-slate-600">
                          سن <bdi className="font-mono tabular-nums">{p.settings.pen || '—'}</bdi> · ضغط{' '}
                          <bdi className="font-mono tabular-nums">{p.settings.press || '—'}</bdi> · سرعة{' '}
                          <bdi className="font-mono tabular-nums">{p.settings.vd || '—'}</bdi>
                          {Number(p.settings.pauseMm || '0') > 0 && (
                            <>
                              {' '}
                              · توقف كل{' '}
                              <bdi className="font-mono tabular-nums">
                                {(Number(p.settings.pauseMm) / 1000).toFixed(0)}م
                              </bdi>
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[34px]"
                    >
                      <Edit2 className="h-3 w-3" aria-hidden="true" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProfile(p.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[34px]"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>نسخ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(p.id)}
                      disabled={profiles.length <= 1}
                      aria-label={`حذف بروفايل ${p.name}`}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer min-h-[34px]"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Create New Profile */}
          <form
            onSubmit={handleCreate}
            className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <h3 className="text-sm font-semibold text-slate-900">إنشاء بروفايل جديد</h3>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="مثال: فلوماستر أسود 1.0"
              aria-label="اسم البروفايل الجديد"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-h-[40px]"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="وصف أو ملاحظة (اختياري)"
              aria-label="وصف البروفايل الجديد"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none min-h-[36px]"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {PROFILE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    aria-label={`لون ${c}`}
                    className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                      newColor === c ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={copyCurrent}
                  onChange={(e) => setCopyCurrent(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
                <span>نسخ الحالي</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer min-h-[42px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>أضف البروفايل</span>
            </button>
          </form>

          {/* Export / Import Profiles */}
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onExportProfiles}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-blue-600 cursor-pointer min-h-[40px]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تصدير البروفايلات</span>
            </button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-blue-600 min-h-[40px]">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>استيراد بروفايلات</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportProfiles(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
