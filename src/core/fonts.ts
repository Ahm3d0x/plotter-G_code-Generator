import type { PlotTextStyle, TextStrokeMode } from '../types/plotter';

export type FontLang = 'ar' | 'en';
export type FontStyleTag = 'ballpoint' | 'naskh' | 'ruqaa' | 'gift' | 'hand' | 'modern';

export interface PlotFontDef {
  id: string;
  family: string;
  label: string;
  styleLabel: string;
  lang: FontLang;
  category: FontStyleTag;
  sample: string;
  hasBold: boolean;
  hasLight?: boolean;
  /** Pure mathematical single-stroke vector font (true 1-line ballpoint / CAD lettering) */
  vectorSingleLine?: boolean;
  /** Best plotter drawing mode for this font */
  recommendedMode: TextStrokeMode;
}

export const PLOT_FONTS: PlotFontDef[] = [
  // =========================================================================
  // True Single-Line Ballpoint & Drafting Vector Fonts (English / Numbers / Symbols)
  // =========================================================================
  {
    id: 'ballpoint-print',
    family: 'Kalam',
    label: 'قلم جاف ملاحظات',
    styleLabel: 'مفرد رفيع (مسار واحد)',
    lang: 'en',
    category: 'ballpoint',
    sample: 'Notes & study pages cleanly',
    hasBold: false,
    vectorSingleLine: true,
    recommendedMode: 'single',
  },
  {
    id: 'ballpoint-script',
    family: 'Sacramento',
    label: 'قلم جاف متصل',
    styleLabel: 'كورسيف بسحبة واحدة',
    lang: 'en',
    category: 'ballpoint',
    sample: 'Controlling electric circuits',
    hasBold: false,
    vectorSingleLine: true,
    recommendedMode: 'single',
  },
  {
    id: 'drafting-mono',
    family: 'JetBrains Mono',
    label: 'قلم هندسي رفيع',
    styleLabel: 'معماري / CAD مفرد',
    lang: 'en',
    category: 'ballpoint',
    sample: '70-0 CLEAR Scale 1:50',
    hasBold: false,
    vectorSingleLine: true,
    recommendedMode: 'single',
  },

  // =========================================================================
  // Arabic Fonts (15 offline curated styles: thin ballpoint, Naskh, Ruqaa, Nastaliq, Kufi, Modern)
  // =========================================================================
  {
    id: 'tajawal',
    family: 'Tajawal',
    label: 'تجوال رفيع',
    styleLabel: 'قلم جاف عربي يومي',
    lang: 'ar',
    category: 'ballpoint',
    sample: 'ملاحظات واضحة بخط قلم جاف رفيع',
    hasBold: true,
    hasLight: true,
    recommendedMode: 'single',
  },
  {
    id: 'noto-naskh-arabic',
    family: 'Noto Naskh Arabic',
    label: 'نوتو نسخ رفيع',
    styleLabel: 'نسخ دقيق للفقرات والتشكيل',
    lang: 'ar',
    category: 'naskh',
    sample: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'ibm-plex-sans-arabic',
    family: 'IBM Plex Sans Arabic',
    label: 'بليكس عربي رفيع',
    styleLabel: 'حديث رفيع ومنظم',
    lang: 'ar',
    category: 'ballpoint',
    sample: 'نصوص وتقارير طويلة بوضوح تام',
    hasBold: true,
    hasLight: true,
    recommendedMode: 'single',
  },
  {
    id: 'harmattan',
    family: 'Harmattan',
    label: 'هرمتان',
    styleLabel: 'نسخ خفيف سهل القراءة',
    lang: 'ar',
    category: 'naskh',
    sample: 'كتابة سريعة ومرتبة على الورق',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'aref-ruqaa',
    family: 'Aref Ruqaa',
    label: 'عارف رقعة',
    styleLabel: 'رقعة يدوي أصيل',
    lang: 'ar',
    category: 'ruqaa',
    sample: 'أهلاً وسهلاً بك في عالم الرسم',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'lateef',
    family: 'Lateef',
    label: 'لطيف',
    styleLabel: 'خط جوابات ورسائل رقيق',
    lang: 'ar',
    category: 'naskh',
    sample: 'كل عام وأنت بخير وسعادة',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'scheherazade-new',
    family: 'Scheherazade New',
    label: 'شهرزاد',
    styleLabel: 'نسخ كلاسيكي بالتشكيل',
    lang: 'ar',
    category: 'naskh',
    sample: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'gulzar',
    family: 'Gulzar',
    label: 'جلزار نستعليق',
    styleLabel: 'فارسي / نستعليق فني',
    lang: 'ar',
    category: 'gift',
    sample: 'جمال الخط العربي الأصيل',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'alexandria',
    family: 'Alexandria',
    label: 'إسكندرية رفيع',
    styleLabel: 'هندسي رفيع وعصري',
    lang: 'ar',
    category: 'modern',
    sample: 'كلام كتير مرتب بسلاسة تامة',
    hasBold: true,
    hasLight: true,
    recommendedMode: 'single',
  },
  {
    id: 'cairo',
    family: 'Cairo',
    label: 'كايرو',
    styleLabel: 'حديث متوازن وعريض',
    lang: 'ar',
    category: 'modern',
    sample: 'عناوين وملاحظات منظمة',
    hasBold: true,
    hasLight: true,
    recommendedMode: 'single',
  },
  {
    id: 'amiri',
    family: 'Amiri',
    label: 'أميري',
    styleLabel: 'نسخ طباعي فخم',
    lang: 'ar',
    category: 'naskh',
    sample: 'رسالة من القلب للقلب',
    hasBold: true,
    recommendedMode: 'outline',
  },
  {
    id: 'el-messiri',
    family: 'El Messiri',
    label: 'المسيري',
    styleLabel: 'عربي أنيق للدعوات',
    lang: 'ar',
    category: 'modern',
    sample: 'تصميم أنيق ولمسة فنية',
    hasBold: true,
    recommendedMode: 'outline',
  },
  {
    id: 'rakkas',
    family: 'Rakkas',
    label: 'رقاص فني',
    styleLabel: 'عناوين وكاليجرافي جريء',
    lang: 'ar',
    category: 'gift',
    sample: 'هدية مميزة من القلب',
    hasBold: false,
    recommendedMode: 'outline',
  },
  {
    id: 'reem-kufi',
    family: 'Reem Kufi',
    label: 'ريم كوفي',
    styleLabel: 'كوفي هندسي للوحات',
    lang: 'ar',
    category: 'gift',
    sample: 'هدية خاصة لك',
    hasBold: true,
    recommendedMode: 'outline',
  },
  {
    id: 'marhey',
    family: 'Marhey',
    label: 'مرحي',
    styleLabel: 'يدوي لطيف للكروت',
    lang: 'ar',
    category: 'hand',
    sample: 'يوم سعيد دائماً',
    hasBold: true,
    recommendedMode: 'outline',
  },

  // =========================================================================
  // English Handwriting, Thin Notes, Calligraphy & Serif Fonts (14 @fontsource)
  // =========================================================================
  {
    id: 'kalam',
    family: 'Kalam',
    label: 'Kalam',
    styleLabel: 'خط يد رفيع للملاحظات',
    lang: 'en',
    category: 'hand',
    sample: 'Physics Lecture Notes - Unit 4',
    hasBold: true,
    hasLight: true,
    recommendedMode: 'single',
  },
  {
    id: 'shadows-into-light',
    family: 'Shadows Into Light',
    label: 'Shadows Into Light',
    styleLabel: 'خط يد رفيع وواضح',
    lang: 'en',
    category: 'hand',
    sample: 'Simple everyday notebook text',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'architects-daughter',
    family: 'Architects Daughter',
    label: 'Architects Daughter',
    styleLabel: 'ملاحظات مهندسين',
    lang: 'en',
    category: 'hand',
    sample: 'Experiment 07: Focal Length',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'caveat',
    family: 'Caveat',
    label: 'Caveat',
    styleLabel: 'خط يد طبيعي سريع',
    lang: 'en',
    category: 'hand',
    sample: 'With Love & Joy',
    hasBold: true,
    recommendedMode: 'single',
  },
  {
    id: 'patrick-hand',
    family: 'Patrick Hand',
    label: 'Patrick Hand',
    styleLabel: 'قلم يومي مرتب',
    lang: 'en',
    category: 'hand',
    sample: 'Just a quick reminder',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'indie-flower',
    family: 'Indie Flower',
    label: 'Indie Flower',
    styleLabel: 'ملاحظات خفيفة',
    lang: 'en',
    category: 'hand',
    sample: 'Have a great day',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'homemade-apple',
    family: 'Homemade Apple',
    label: 'Homemade Apple',
    styleLabel: 'توقيع ورسائل يدوية',
    lang: 'en',
    category: 'hand',
    sample: 'Warmest wishes always',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'sacramento',
    family: 'Sacramento',
    label: 'Sacramento',
    styleLabel: 'متصل رفيع للدعوات',
    lang: 'en',
    category: 'gift',
    sample: 'Forever & Always',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'allura',
    family: 'Allura',
    label: 'Allura',
    styleLabel: 'كاليجرافي انسيابي رقيق',
    lang: 'en',
    category: 'gift',
    sample: 'You Are Invited',
    hasBold: false,
    recommendedMode: 'single',
  },
  {
    id: 'great-vibes',
    family: 'Great Vibes',
    label: 'Great Vibes',
    styleLabel: 'هدايا ودعوات فاخرة',
    lang: 'en',
    category: 'gift',
    sample: 'Happy Birthday',
    hasBold: false,
    recommendedMode: 'outline',
  },
  {
    id: 'dancing-script',
    family: 'Dancing Script',
    label: 'Dancing Script',
    styleLabel: 'كروت مائل حيوي',
    lang: 'en',
    category: 'gift',
    sample: 'Thank You Dear',
    hasBold: true,
    recommendedMode: 'outline',
  },
  {
    id: 'pacifico',
    family: 'Pacifico',
    label: 'Pacifico',
    styleLabel: 'فرشاة ناعمة للعناوين',
    lang: 'en',
    category: 'gift',
    sample: 'Best Wishes',
    hasBold: false,
    recommendedMode: 'outline',
  },
  {
    id: 'playfair-display',
    family: 'Playfair Display',
    label: 'Playfair Display',
    styleLabel: 'كلاسيكي فخم (Serif)',
    lang: 'en',
    category: 'modern',
    sample: 'The Art of Writing',
    hasBold: true,
    recommendedMode: 'outline',
  },
  {
    id: 'cinzel',
    family: 'Cinzel',
    label: 'Cinzel',
    styleLabel: 'نقوش رومانية فاخرة',
    lang: 'en',
    category: 'modern',
    sample: 'CHAPTER ONE',
    hasBold: true,
    recommendedMode: 'outline',
  },
];

export const DEFAULT_FONT_ID = 'tajawal';

export function getPlotFont(fontId?: string): PlotFontDef {
  return PLOT_FONTS.find((f) => f.id === fontId) || PLOT_FONTS[0];
}

export function suggestFontForText(text: string, fallbackId = DEFAULT_FONT_ID): string {
  const hasArabic = /[\u0600-\u06ff]/.test(text);
  const current = getPlotFont(fallbackId);
  if (hasArabic && current.lang === 'en') return 'tajawal';
  if (!hasArabic && /[a-zA-Z]/.test(text) && current.lang === 'ar') return 'ballpoint-print';
  return current.id;
}

export function defaultTextStyle(text = '', fontId = DEFAULT_FONT_ID): PlotTextStyle {
  const def = getPlotFont(fontId);
  return {
    text,
    fontId: def.id,
    weight: def.hasLight ? 300 : 400,
    italic: false,
    strokePx: 0,
    letterGap: 0,
    lineHeight: 1.4,
    align: def.lang === 'ar' ? 'right' : 'left',
    strokeMode: 'single',
    wrapCols: 48,
  };
}

export async function ensurePlotFontLoaded(
  fontId: string,
  weight: 300 | 400 | 700 = 400,
  italic = false
): Promise<void> {
  const def = getPlotFont(fontId);
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const effectiveWeight =
    weight === 700 && def.hasBold ? 700 : weight === 300 && def.hasLight ? 300 : 400;
  const spec = `${italic ? 'italic ' : ''}${effectiveWeight} 64px "${def.family}"`;
  try {
    await document.fonts.load(spec);
  } catch {
    // Fallback to already-loaded system/default font if unavailable
  }
}
