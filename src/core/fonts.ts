import type { PlotTextStyle } from '../types/plotter';

export type FontLang = 'ar' | 'en';
export type FontStyleTag = 'naskh' | 'ruqaa' | 'gift' | 'hand' | 'modern';

export interface PlotFontDef {
  id: string;
  family: string;
  label: string;
  styleLabel: string;
  lang: FontLang;
  category: FontStyleTag;
  sample: string;
  hasBold: boolean;
}

export const PLOT_FONTS: PlotFontDef[] = [
  // Arabic Fonts (all bundled offline via @fontsource)
  {
    id: 'aref-ruqaa',
    family: 'Aref Ruqaa',
    label: 'عارف رقعة',
    styleLabel: 'رقعة يدوي',
    lang: 'ar',
    category: 'ruqaa',
    sample: 'أهلاً وسهلاً بك',
    hasBold: true,
  },
  {
    id: 'amiri',
    family: 'Amiri',
    label: 'أميري',
    styleLabel: 'نسخ كلاسيكي',
    lang: 'ar',
    category: 'naskh',
    sample: 'رسالة من القلب',
    hasBold: true,
  },
  {
    id: 'lateef',
    family: 'Lateef',
    label: 'لطيف',
    styleLabel: 'خط جوابات',
    lang: 'ar',
    category: 'naskh',
    sample: 'كل عام وأنت بخير',
    hasBold: true,
  },
  {
    id: 'scheherazade-new',
    family: 'Scheherazade New',
    label: 'شهرزاد',
    styleLabel: 'نسخ تقليدي',
    lang: 'ar',
    category: 'naskh',
    sample: 'بسم الله الرحمن الرحيم',
    hasBold: true,
  },
  {
    id: 'reem-kufi',
    family: 'Reem Kufi',
    label: 'ريم كوفي',
    styleLabel: 'هدايا وعناوين',
    lang: 'ar',
    category: 'gift',
    sample: 'هدية خاصة لك',
    hasBold: true,
  },
  {
    id: 'marhey',
    family: 'Marhey',
    label: 'مرحي',
    styleLabel: 'يدوي لطيف',
    lang: 'ar',
    category: 'hand',
    sample: 'يوم سعيد دائماً',
    hasBold: true,
  },
  {
    id: 'ibm-plex-arabic',
    family: 'IBM Plex Sans Arabic',
    label: 'بليكس عربي',
    styleLabel: 'حديث وواضح',
    lang: 'ar',
    category: 'modern',
    sample: 'نص مرتب وواضح',
    hasBold: true,
  },
  // English / Latin Handwriting & Gift Fonts (all bundled offline via @fontsource)
  {
    id: 'caveat',
    family: 'Caveat',
    label: 'Caveat',
    styleLabel: 'خط يد طبيعي',
    lang: 'en',
    category: 'hand',
    sample: 'With Love & Joy',
    hasBold: true,
  },
  {
    id: 'great-vibes',
    family: 'Great Vibes',
    label: 'Great Vibes',
    styleLabel: 'هدايا ودعوات',
    lang: 'en',
    category: 'gift',
    sample: 'Happy Birthday',
    hasBold: false,
  },
  {
    id: 'dancing-script',
    family: 'Dancing Script',
    label: 'Dancing Script',
    styleLabel: 'كروت مائل',
    lang: 'en',
    category: 'gift',
    sample: 'Thank You Dear',
    hasBold: true,
  },
  {
    id: 'pacifico',
    family: 'Pacifico',
    label: 'Pacifico',
    styleLabel: 'فرشاة ناعمة',
    lang: 'en',
    category: 'gift',
    sample: 'Best Wishes',
    hasBold: false,
  },
  {
    id: 'patrick-hand',
    family: 'Patrick Hand',
    label: 'Patrick Hand',
    styleLabel: 'قلم إنسان يومي',
    lang: 'en',
    category: 'hand',
    sample: 'Just a quick note',
    hasBold: false,
  },
  {
    id: 'indie-flower',
    family: 'Indie Flower',
    label: 'Indie Flower',
    styleLabel: 'ملاحظات يدوية',
    lang: 'en',
    category: 'hand',
    sample: 'Have a great day',
    hasBold: false,
  },
];

export const DEFAULT_FONT_ID = 'aref-ruqaa';

export function getPlotFont(fontId?: string): PlotFontDef {
  return PLOT_FONTS.find((f) => f.id === fontId) || PLOT_FONTS[0];
}

export function suggestFontForText(text: string, fallbackId = DEFAULT_FONT_ID): string {
  const hasArabic = /[\u0600-\u06ff]/.test(text);
  const current = getPlotFont(fallbackId);
  if (hasArabic && current.lang === 'en') return 'aref-ruqaa';
  if (!hasArabic && /[a-zA-Z]/.test(text) && current.lang === 'ar') return 'caveat';
  return current.id;
}

export function defaultTextStyle(text = '', fontId = DEFAULT_FONT_ID): PlotTextStyle {
  return {
    text,
    fontId,
    weight: 400,
    italic: false,
    strokePx: 0,
    letterGap: 0,
    lineHeight: 1.35,
    align: 'center',
  };
}

export async function ensurePlotFontLoaded(
  fontId: string,
  weight: 400 | 700 = 400,
  italic = false
): Promise<void> {
  const def = getPlotFont(fontId);
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const effectiveWeight = def.hasBold ? weight : 400;
  const spec = `${italic ? 'italic ' : ''}${effectiveWeight} 64px "${def.family}"`;
  try {
    await document.fonts.load(spec);
  } catch {
    // Fallback to already-loaded system/default font if unavailable
  }
}
