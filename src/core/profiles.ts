import type { PenProfile, PlotSettingKey, PlotSettings, SettingFieldDef } from '../types/plotter';

export const PAPER_FIELDS: SettingFieldDef[] = [
  { key: 'bw', label: 'عرض البيد (أقصى 256)', defaultValue: '256', step: '1' },
  { key: 'bh', label: 'عمق البيد (أقصى 256)', defaultValue: '256', step: '1' },
  { key: 'pw', label: 'عرض الورقة', defaultValue: '210', step: '0.5' },
  { key: 'ph', label: 'طول الورقة', defaultValue: '148', step: '0.5' },
  { key: 'px', label: 'الورقة من الشمال', defaultValue: '23', step: '0.5' },
  { key: 'py', label: 'الورقة من قدّام', defaultValue: '30', step: '0.5' },
  { key: 'mg', label: 'هامش البرواز', defaultValue: '5', step: '0.5' },
  { key: 'strict', label: 'امنع الرسم برّه الورقة (1 أو 0)', defaultValue: '1', step: '1' },
  { key: 'snap', label: 'السحب على شبكة (مم، 0 = حر)', defaultValue: '0', step: '0.5' },
];

export const PEN_FIELDS: SettingFieldDef[] = [
  { key: 'tip', label: 'سن القلم تحت النوزل', defaultValue: '', step: '0.1', hint: 'مباشر بالمللي من معايرة 1' },
  { key: 'pl', label: 'ضغط الخط الخفيف', defaultValue: '0.15', step: '0.1' },
  { key: 'press', label: 'ضغط الخط المتوسط', defaultValue: '0.8', step: '0.1' },
  { key: 'phv', label: 'ضغط الخط التقيل', defaultValue: '2.0', step: '0.1' },
  { key: 'pen', label: 'عرض خط سن القلم (مم)', defaultValue: '0.5', step: '0.05' },
  { key: 'lap', label: 'تداخل خطوط التعبئة %', defaultValue: '15', step: '1' },
  { key: 'dbl', label: 'إزاحة المرة التانية للتقيل (0 = مرة واحدة)', defaultValue: '0.25', step: '0.05' },
  { key: 'hop', label: 'الرفع بين الخطوط', defaultValue: '2.5', step: '0.1' },
  {
    key: 'th',
    label: 'ارتفاع لوح إضافي بعد الهوم (0 = على الورقة)',
    defaultValue: '0',
    step: '0.1',
    hint: 'صاج البيد والورقة محسوبين تلقائيًا في الهوم — خليه 0',
  },
  { key: 'ox', label: 'offset القلم X', defaultValue: '0', step: '0.1' },
  { key: 'oy', label: 'offset القلم Y (قدّام = سالب)', defaultValue: '', step: '0.1', hint: 'يُحسب من معايرة 2' },
  { key: 'temp', label: 'حرارة النوزل (مجرّبة: 170)', defaultValue: '170', step: '1' },
];

export const MOTION_FIELDS: SettingFieldDef[] = [
  { key: 'vd', label: 'سرعة الرسم مم/ث', defaultValue: '110', step: '5' },
  { key: 'vt', label: 'سرعة التنقل مم/ث', defaultValue: '220', step: '5' },
  { key: 'acc', label: 'تسارع الرسم', defaultValue: '2200', step: '100' },
  { key: 'acct', label: 'تسارع التنقل', defaultValue: '4000', step: '100' },
  { key: 'wait', label: 'مهلة تركيب القلم (ثانية)', defaultValue: '25', step: '1' },
];

export const ALL_FIELDS: SettingFieldDef[] = [
  ...PAPER_FIELDS,
  ...PEN_FIELDS,
  ...MOTION_FIELDS,
];

export const SETTING_LABELS: Record<PlotSettingKey, string> = ALL_FIELDS.reduce(
  (acc, f) => {
    acc[f.key] = f.label;
    return acc;
  },
  {} as Record<PlotSettingKey, string>
);

export const DEFAULT_SETTINGS: PlotSettings = ALL_FIELDS.reduce(
  (acc, f) => {
    acc[f.key] = f.defaultValue;
    return acc;
  },
  {} as PlotSettings
);

export const PROFILE_COLORS = [
  '#1D5BC6',
  '#14202E',
  '#B91C1C',
  '#0F766E',
  '#B45309',
  '#6D28D9',
];

export interface PenPresetDef {
  id: string;
  label: string;
  description: string;
  color: string;
  settings: Partial<PlotSettings>;
}

export const PEN_PRESETS: PenPresetDef[] = [
  {
    id: 'ballpoint-05',
    label: 'جاف 0.5 مم',
    description: 'رسم يومي متوازن وسريع (115 مم/ث)',
    color: '#1D5BC6',
    settings: {
      pen: '0.5',
      pl: '0.15',
      press: '0.8',
      phv: '2.0',
      lap: '15',
      dbl: '0.25',
      hop: '2.5',
      th: '0',
      vd: '115',
      vt: '220',
      acc: '2500',
      acct: '4000',
    },
  },
  {
    id: 'ballpoint-07',
    label: 'جاف 0.7 مم',
    description: 'خط أوضح وتعبئة سريعة (115 مم/ث)',
    color: '#0F766E',
    settings: {
      pen: '0.7',
      pl: '0.15',
      press: '0.8',
      phv: '1.9',
      lap: '15',
      dbl: '0.25',
      hop: '2.5',
      th: '0',
      vd: '115',
      vt: '220',
      acc: '2500',
      acct: '4000',
    },
  },
  {
    id: 'marker-10',
    label: 'فلوماستر 1.0 مم',
    description: 'ضغط خفيف لمنع انتشار الحبر (95 مم/ث)',
    color: '#B91C1C',
    settings: {
      pen: '1',
      pl: '0.1',
      press: '0.45',
      phv: '1.2',
      lap: '20',
      dbl: '0.2',
      hop: '3.0',
      th: '0',
      vd: '95',
      vt: '200',
      acc: '2200',
      acct: '3500',
    },
  },
  {
    id: 'pencil-hb',
    label: 'رصاص HB (متوازن)',
    description: 'سريع (105 مم/ث) وفاتح ناعم جدًا وخطوط قريبة وضغط أقوى للغامق (0.1 ← 2.4 مم)',
    color: '#334155',
    settings: {
      pen: '0.6',
      pl: '0.1',
      press: '0.6',
      phv: '2.4',
      lap: '35',
      dbl: '0.18',
      hop: '3.0',
      th: '0',
      vd: '105',
      vt: '220',
      acc: '2200',
      acct: '4000',
    },
  },
  {
    id: 'pencil-2b',
    label: 'رصاص 2B ناعم (تظليل)',
    description: 'سريع (100 مم/ث) وتظليل غني وأسود فحمي بالتكرار (0.1 ← 2.2 مم)',
    color: '#1E293B',
    settings: {
      pen: '0.8',
      pl: '0.1',
      press: '0.55',
      phv: '2.2',
      lap: '40',
      dbl: '0.18',
      hop: '3.0',
      th: '0',
      vd: '100',
      vt: '220',
      acc: '2000',
      acct: '4000',
    },
  },
  {
    id: 'pencil-h',
    label: 'رصاص H صلب (دقيق)',
    description: 'سريع (105 مم/ث) وضغط متدرج قوي للسن الصلب (0.15 ← 2.5 مم)',
    color: '#475569',
    settings: {
      pen: '0.5',
      pl: '0.15',
      press: '0.65',
      phv: '2.5',
      lap: '35',
      dbl: '0.18',
      hop: '3.2',
      th: '0',
      vd: '105',
      vt: '220',
      acc: '2200',
      acct: '4000',
    },
  },
  {
    id: 'pencil-mech-05',
    label: 'رصاص ميكانيكي 0.5 مم',
    description: 'سريع (100 مم/ث) وحماية للسن الرفيع مع تدرج بالتكرار (0.1 ← 1.8 مم)',
    color: '#64748B',
    settings: {
      pen: '0.5',
      pl: '0.1',
      press: '0.5',
      phv: '1.8',
      lap: '35',
      dbl: '0.15',
      hop: '2.8',
      th: '0',
      vd: '100',
      vt: '200',
      acc: '2000',
      acct: '3500',
    },
  },
];

export const PAPER_PRESETS = [
  { value: '210,148', label: 'A5 بالعرض (210×148)' },
  { value: '148,210', label: 'A5 بالطول (148×210)' },
  { value: '148,105', label: 'A6 بالعرض (148×105)' },
  { value: '105,148', label: 'A6 بالطول (105×148)' },
  { value: '150,100', label: 'كارت 10×15 (150×100)' },
  { value: '200,200', label: 'مربع 20×20 (200×200)' },
];

export interface ProfileTipClearance {
  maxPress: number;
  minTip: number;
  recommendedTip: number;
  tip: number | null;
  clearance: number | null;
  status: 'missing' | 'unsafe' | 'ok';
}

export function getProfileTipClearance(settings: PlotSettings): ProfileTipClearance {
  const num = (v: string | undefined): number => {
    const n = parseFloat(String(v ?? '').trim());
    return Number.isFinite(n) ? n : 0;
  };
  const maxPress = Number(Math.max(0, num(settings.pl), num(settings.press), num(settings.phv)).toFixed(2));
  const minTip = Number((maxPress + 0.5).toFixed(1));
  const recommendedTip = Math.ceil(maxPress + 1.0);
  const rawTip = String(settings.tip ?? '').trim();
  const parsedTip = rawTip === '' ? NaN : parseFloat(rawTip);
  if (!Number.isFinite(parsedTip)) {
    return { maxPress, minTip, recommendedTip, tip: null, clearance: null, status: 'missing' };
  }
  const clearance = Number((parsedTip - maxPress).toFixed(2));
  const status = parsedTip < minTip ? 'unsafe' : 'ok';
  return { maxPress, minTip, recommendedTip, tip: parsedTip, clearance, status };
}

export function buildDefaultPencilProfile(
  baseSettings: PlotSettings,
  presetId: 'pencil-hb' | 'pencil-2b' | 'pencil-h' | 'pencil-mech-05' = 'pencil-hb',
  now = Date.now()
): PenProfile {
  const preset = PEN_PRESETS.find((p) => p.id === presetId) || PEN_PRESETS[3];
  return {
    id: presetId === 'pencil-hb' ? 'default-pencil-hb' : `prof_${presetId}_${now}`,
    name: `قلم ${preset.label}`,
    description: preset.description,
    color: preset.color,
    // Keep user's calibrated printer offsets (tip, ox, oy, th, temp) & paper size
    settings: {
      ...DEFAULT_SETTINGS,
      ...baseSettings,
      ...preset.settings,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialProfiles(
  legacySettings?: Partial<PlotSettings>,
  now = Date.now()
): PenProfile[] {
  const mergedDefault: PlotSettings = { ...DEFAULT_SETTINGS, ...legacySettings };
  return [
    {
      id: 'default-pen',
      name: 'القلم الأساسي (جاف 0.5)',
      description: 'الإعدادات المحفوظة الافتراضية',
      color: PROFILE_COLORS[0],
      settings: mergedDefault,
      createdAt: now,
      updatedAt: now,
    },
    buildDefaultPencilProfile(mergedDefault, 'pencil-hb', now),
  ];
}

export function createProfile(
  name: string,
  baseSettings: PlotSettings,
  color = PROFILE_COLORS[0],
  description = '',
  now = Date.now()
): PenProfile {
  return {
    id: `prof_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'بروفايل جديد',
    description: description.trim() || undefined,
    color,
    settings: { ...DEFAULT_SETTINGS, ...baseSettings },
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateProfile(source: PenProfile, now = Date.now()): PenProfile {
  const nextColor =
    PROFILE_COLORS[(PROFILE_COLORS.indexOf(source.color) + 1) % PROFILE_COLORS.length];
  return createProfile(
    `${source.name} (نسخة)`,
    { ...source.settings },
    nextColor,
    source.description,
    now
  );
}

export function updateProfileSetting(
  profiles: PenProfile[],
  profileId: string,
  key: PlotSettingKey,
  value: string,
  now = Date.now()
): PenProfile[] {
  return profiles.map((p) =>
    p.id === profileId
      ? { ...p, settings: { ...p.settings, [key]: value }, updatedAt: now }
      : p
  );
}

export function patchProfileSettings(
  profiles: PenProfile[],
  profileId: string,
  patch: Partial<PlotSettings>,
  now = Date.now()
): PenProfile[] {
  return profiles.map((p) =>
    p.id === profileId
      ? { ...p, settings: { ...p.settings, ...patch }, updatedAt: now }
      : p
  );
}

export function hasSettingChanges(
  draft: PlotSettings,
  committed: PlotSettings,
  keys: readonly PlotSettingKey[]
): boolean {
  return keys.some((k) => String(draft[k] ?? '') !== String(committed[k] ?? ''));
}

export function pickSettingsPatch(
  draft: PlotSettings,
  keys: readonly PlotSettingKey[]
): Partial<PlotSettings> {
  const patch: Partial<PlotSettings> = {};
  for (const k of keys) {
    patch[k] = draft[k];
  }
  return patch;
}

export function renameProfile(
  profiles: PenProfile[],
  profileId: string,
  name: string,
  color?: string,
  description?: string,
  now = Date.now()
): PenProfile[] {
  const trimmed = name.trim();
  if (!trimmed) return profiles;
  return profiles.map((p) =>
    p.id === profileId
      ? {
          ...p,
          name: trimmed,
          color: color ?? p.color,
          description: description !== undefined ? description.trim() || undefined : p.description,
          updatedAt: now,
        }
      : p
  );
}

export function deleteProfile(
  profiles: PenProfile[],
  profileId: string
): { profiles: PenProfile[]; removed: boolean } {
  // Always keep at least one profile
  if (profiles.length <= 1) return { profiles, removed: false };
  const next = profiles.filter((p) => p.id !== profileId);
  if (next.length === profiles.length) return { profiles, removed: false };
  return { profiles: next, removed: true };
}

export function sanitizeImportedProfiles(raw: unknown): PenProfile[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { profiles?: unknown[] }).profiles)
      ? (raw as { profiles: unknown[] }).profiles
      : null;
  if (!list || list.length === 0) return null;

  const now = Date.now();
  const valid: PenProfile[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<PenProfile>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    const settings: PlotSettings = { ...DEFAULT_SETTINGS };
    if (obj.settings && typeof obj.settings === 'object') {
      for (const f of ALL_FIELDS) {
        const val = (obj.settings as Record<string, unknown>)[f.key];
        if (val !== undefined && val !== null) {
          settings[f.key] = String(val);
        }
      }
    }
    valid.push({
      id:
        typeof obj.id === 'string' && obj.id
          ? obj.id
          : `imp_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: obj.name.trim(),
      description: typeof obj.description === 'string' ? obj.description : undefined,
      color: typeof obj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.color)
        ? obj.color
        : PROFILE_COLORS[valid.length % PROFILE_COLORS.length],
      settings,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
      updatedAt: now,
    });
  }
  return valid.length > 0 ? valid : null;
}

/** Reads legacy `pp2_*` keys from an existing HTML installation if present. */
export function readLegacySettingsFromStorage(
  getItem: (key: string) => string | null
): Partial<PlotSettings> | undefined {
  const found: Partial<PlotSettings> = {};
  let hasAny = false;
  for (const f of ALL_FIELDS) {
    const val = getItem(`pp2_${f.key}`);
    if (val !== null) {
      found[f.key] = val;
      hasAny = true;
    }
  }
  return hasAny ? found : undefined;
}
