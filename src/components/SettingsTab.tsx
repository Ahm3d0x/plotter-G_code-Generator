import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit2,
  Plus,
  RotateCcw,
  Save,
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
  MOTION_FIELDS,
  PEN_FIELDS,
  PEN_PRESETS,
  PROFILE_COLORS,
  getProfileTipClearance,
  hasSettingChanges,
  pickSettingsPatch,
} from '../core/profiles';

const PEN_KEYS: PlotSettingKey[] = PEN_FIELDS.map((f) => f.key);
const MOTION_KEYS: PlotSettingKey[] = MOTION_FIELDS.map((f) => f.key);
const PEN_AND_MOTION_KEYS: PlotSettingKey[] = [...PEN_KEYS, ...MOTION_KEYS];

interface SettingsTabProps {
  subTab: SettingsSubTab;
  onSubTabChange: (t: SettingsSubTab) => void;
  profiles: PenProfile[];
  activeProfile: PenProfile;
  onSaveSettings: (patch: Partial<PlotSettings>, sectionLabel: string) => void;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, color: string, description: string, copyCurrent: boolean) => void;
  onDuplicateProfile: (id: string) => void;
  onRenameProfile: (id: string, name: string, color: string, description: string) => void;
  onUpdateProfileTip?: (id: string, tip: string) => void;
  onDeleteProfile: (id: string) => void;
  onExportProfiles: () => void;
  onImportProfiles: (file: File) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  subTab,
  onSubTabChange,
  profiles,
  activeProfile,
  onSaveSettings,
  onSelectProfile,
  onCreateProfile,
  onDuplicateProfile,
  onRenameProfile,
  onUpdateProfileTip,
  onDeleteProfile,
  onExportProfiles,
  onImportProfiles,
}) => {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(PROFILE_COLORS[1]);
  const [copyCurrent, setCopyCurrent] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editColor, setEditColor] = useState(PROFILE_COLORS[0]);
  const [editTip, setEditTip] = useState('');

  const settings = activeProfile.settings;
  const [draft, setDraft] = useState<PlotSettings>(() => ({ ...settings }));
  const [justSavedSection, setJustSavedSection] = useState<string | null>(null);

  const committedSig = PEN_AND_MOTION_KEYS.map((k) => settings[k] ?? '').join('|');

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      ...pickSettingsPatch(settings, PEN_AND_MOTION_KEYS),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile.id, committedSig]);

  const activeTipInfo = getProfileTipClearance(draft);
  const isDirty = hasSettingChanges(draft, settings, PEN_AND_MOTION_KEYS);

  const updateDraftField = (key: PlotSettingKey, value: string) => {
    setJustSavedSection(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const applyDraftPatch = (patch: Partial<PlotSettings>) => {
    setJustSavedSection(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const commitDraft = (sectionLabel: string) => {
    onSaveSettings(pickSettingsPatch(draft, PEN_AND_MOTION_KEYS), sectionLabel);
    setJustSavedSection(sectionLabel);
  };

  const revertDraft = () => {
    setDraft((prev) => ({ ...prev, ...pickSettingsPatch(settings, PEN_AND_MOTION_KEYS) }));
    setJustSavedSection(null);
  };

  const startEdit = (p: PenProfile) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditDesc(p.description || '');
    setEditColor(p.color);
    setEditTip(p.settings.tip || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    onRenameProfile(editingId, editName, editColor, editDesc);
    if (onUpdateProfileTip) {
      onUpdateProfileTip(editingId, editTip.trim());
    }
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

      {/* Active Profile indicator line */}
      {subTab !== 'profiles' && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: activeProfile.color }}
              aria-hidden="true"
            />
            <span className="truncate font-medium text-slate-700">
              البروفايل النشط: <strong className="text-slate-900">{activeProfile.name}</strong>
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitDraft('القلم');
          }}
          className="space-y-3"
        >
          <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
            <span>نوع القلم (تعبئة سريعة)</span>
            <select
              defaultValue=""
              onChange={(e) => {
                const preset = PEN_PRESETS.find((p) => p.id === e.target.value);
                if (preset) {
                  applyDraftPatch(preset.settings);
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
              <div key={f.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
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
                    value={draft[f.key]}
                    placeholder={f.key === 'tip' || f.key === 'oy' ? 'مطلوب' : ''}
                    onChange={(e) => updateDraftField(f.key, e.target.value)}
                    className="w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-amber-600 focus:border-blue-600 focus:outline-none min-h-[38px]"
                  />
                </div>
                {f.key === 'tip' && (
                  <p
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                      activeTipInfo.status === 'ok'
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : 'border-amber-200 bg-amber-50/80 text-amber-900'
                    }`}
                  >
                    {activeTipInfo.status === 'missing' && (
                      <>
                        مطلوب لهذا البروفايل بروز <strong className="font-mono tabular-nums">{activeTipInfo.minTip}</strong> مم على الأقل (أقصى ضغط{' '}
                        <bdi className="font-mono tabular-nums">{activeTipInfo.maxPress}</bdi> + 0.5) — والمُفضّل{' '}
                        <strong className="font-mono tabular-nums">{activeTipInfo.recommendedTip}</strong> مم.
                      </>
                    )}
                    {activeTipInfo.status === 'unsafe' && (
                      <>
                        البروز الحالي (<bdi className="font-mono tabular-nums">{activeTipInfo.tip}</bdi> مم) أقل من المطلوب لأقصى ضغط (
                        <bdi className="font-mono tabular-nums">{activeTipInfo.maxPress}</bdi> مم). طلّع القلم ليكون البروز{' '}
                        <strong className="font-mono tabular-nums">{activeTipInfo.minTip}</strong> مم على الأقل (أو قيسه من تبويب <strong>معايرة</strong>).
                      </>
                    )}
                    {activeTipInfo.status === 'ok' && (
                      <>
                        خلوص النوزل آمن: <strong className="font-mono tabular-nums">{activeTipInfo.clearance}</strong> مم فوق الورقة عند أقصى ضغط (
                        <bdi className="font-mono tabular-nums">{activeTipInfo.maxPress}</bdi> مم).
                      </>
                    )}
                  </p>
                )}
                {f.key === 'th' && parseFloat(draft.th || '0') > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900">
                    <span>
                      ارتفاع لوح إضافي (<bdi className="font-mono tabular-nums">{draft.th}</bdi> مم) بيرفع القلم فوق الورقة لو عملت هوم والورقة على البيد.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({ ...prev, th: '0' }));
                        onSaveSettings({ th: '0' }, 'القلم');
                        setJustSavedSection('القلم');
                      }}
                      className="shrink-0 rounded border border-amber-300 bg-white px-2 py-1 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      تصفير إلى 0 (الهوم على الورقة)
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <SaveBar
            buttonLabel="حفظ إعدادات القلم"
            profileName={activeProfile.name}
            isDirty={isDirty}
            savedText={justSavedSection === 'القلم' ? `تم حفظ إعدادات القلم في «${activeProfile.name}» بنجاح.` : null}
            onRevert={revertDraft}
          />
        </form>
      )}

      {subTab === 'motion' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitDraft('الحركة');
          }}
          className="space-y-4"
        >
          <div className="space-y-2.5">
            {MOTION_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>{f.label}</span>
                <input
                  type="number"
                  step={f.step || 'any'}
                  value={draft[f.key]}
                  onChange={(e) => updateDraftField(f.key, e.target.value)}
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
                />
              </label>
            ))}
          </div>

          <SaveBar
            buttonLabel="حفظ إعدادات الحركة"
            profileName={activeProfile.name}
            isDirty={isDirty}
            savedText={justSavedSection === 'الحركة' ? `تم حفظ إعدادات الحركة في «${activeProfile.name}» بنجاح.` : null}
            onRevert={revertDraft}
          />
        </form>
      )}

      {subTab === 'profiles' && (
        <div className="space-y-4 pb-4">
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
                    <label className="flex items-center justify-between gap-2 text-xs text-slate-700">
                      <span>
                        بروز القلم تحت النوزل (أقل آمن:{' '}
                        <strong className="font-mono tabular-nums">
                          {getProfileTipClearance(p.settings).minTip}
                        </strong>{' '}
                        مم)
                      </span>
                      <input
                        type="number"
                        step="0.1"
                        value={editTip}
                        onChange={(e) => setEditTip(e.target.value)}
                        placeholder="مثال: 3.5"
                        aria-label={`بروز القلم تحت النوزل لبروفايل ${p.name}`}
                        className="w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[34px]"
                      />
                    </label>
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
                          <bdi className="font-mono tabular-nums">{p.settings.pl || '—'}←{p.settings.phv || p.settings.press || '—'}</bdi> · سرعة{' '}
                          <bdi className="font-mono tabular-nums">{p.settings.vd || '—'}</bdi>
                        </span>
                        {(() => {
                          const info = getProfileTipClearance(p.settings);
                          return (
                            <span
                              className={`mt-0.5 block text-[11px] font-medium ${
                                info.status === 'ok' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {info.status === 'missing' && (
                                <>بروز القلم تحت النوزل: غير محدد (المطلوب {info.minTip} مم+)</>
                              )}
                              {info.status === 'unsafe' && (
                                <>بروز النوزل: {info.tip} مم — أقل من المطلوب ({info.minTip} مم+)</>
                              )}
                              {info.status === 'ok' && (
                                <>بروز النوزل: {info.tip} مم (خلوص آمن {info.clearance} مم)</>
                              )}
                            </span>
                          );
                        })()}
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

const SaveBar: React.FC<{
  buttonLabel: string;
  profileName: string;
  isDirty: boolean;
  savedText: string | null;
  onRevert: () => void;
}> = ({ buttonLabel, profileName, isDirty, savedText, onRevert }) => (
  <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-slate-200 bg-white px-4 pt-3 pb-4 md:-mx-5 md:px-5">
    {isDirty ? (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
        يوجد تعديلات غير محفوظة في «{profileName}» — اضغط حفظ لتثبيتها.
      </p>
    ) : savedText ? (
      <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{savedText}</span>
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
        <span>{buttonLabel}</span>
      </button>
      {isDirty && (
        <button
          type="button"
          onClick={onRevert}
          aria-label="تراجع عن التعديلات"
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>تراجع</span>
        </button>
      )}
    </div>
  </div>
);
