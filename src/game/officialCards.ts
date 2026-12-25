/**
 * Official printed-card artwork extracted from `design files/مونتاج كروت ألعب نحو.pdf`
 * (5x5 tiles per page → public/assets/cards/official/*.jpg).
 * Mapping is keyed by a diacritic-insensitive Arabic text key.
 */
import { GrammarCategory, ShapeType } from './types';

export function normalizeArabicKey(text: string): string {
  return (text || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const TILE = (file: string) => `/assets/cards/official/${file}`;

/** Exact official fronts for the seven shape/joker cards (including golden King & silver Wazir). */
export const OFFICIAL_SHAPE_IMAGES: Record<ShapeType, string> = {
  small_triangle: TILE('official-p1-r1c1.jpg'),
  square: TILE('official-p1-r1c2.jpg'),
  small_circle: TILE('official-p1-r1c3.jpg'),
  big_circle: TILE('official-p1-r4c4.jpg'),
  big_triangle: TILE('official-p2-r5c1.jpg'),
  king: TILE('official-p2-r4c3.jpg'),
  wazir: TILE('official-p2-r4c4.jpg'),
};

/** Official word/sentence tiles: [tile, text, category]. */
export const OFFICIAL_WORD_TILES: Array<{ tile: string; text: string; category: GrammarCategory }> = [
  // p2 — sentence cards
  { tile: 'official-p2-r1c1.jpg', text: 'تقرأ مريم القرآن', category: 'verbal_sentence' },
  { tile: 'official-p2-r1c2.jpg', text: 'أنا مسلم', category: 'nominal_sentence' },
  { tile: 'official-p2-r1c3.jpg', text: 'المسلمون أبطال', category: 'nominal_sentence' },
  { tile: 'official-p2-r1c4.jpg', text: 'الكتاب خير صديق', category: 'nominal_sentence' },
  { tile: 'official-p2-r1c5.jpg', text: 'العلم نور', category: 'nominal_sentence' },
  { tile: 'official-p2-r2c1.jpg', text: 'الصدق نجاة', category: 'nominal_sentence' },
  { tile: 'official-p2-r2c2.jpg', text: 'الرياضة مفيدة', category: 'nominal_sentence' },
  { tile: 'official-p2-r2c3.jpg', text: 'تخرج مهند من الهندسة', category: 'verbal_sentence' },
  { tile: 'official-p2-r2c4.jpg', text: 'يقود عمر الطائرة', category: 'verbal_sentence' },
  { tile: 'official-p2-r2c5.jpg', text: 'يذهب المعلمون إلى المدرسة', category: 'verbal_sentence' },
  { tile: 'official-p2-r3c1.jpg', text: 'معتصم طبيب بارع', category: 'nominal_sentence' },
  { tile: 'official-p2-r3c2.jpg', text: 'قبض الشرطي على اللص', category: 'verbal_sentence' },
  { tile: 'official-p2-r3c3.jpg', text: 'عمتي طبيبة ماهرة', category: 'nominal_sentence' },
  { tile: 'official-p2-r3c4.jpg', text: 'صوتها رائع', category: 'nominal_sentence' },
  { tile: 'official-p2-r3c5.jpg', text: 'سعاد جميلة الخلق', category: 'nominal_sentence' },
  { tile: 'official-p2-r4c1.jpg', text: 'جمانة تحب أبيها', category: 'nominal_sentence' },
  { tile: 'official-p2-r4c2.jpg', text: 'ينزل المطر من السماء', category: 'verbal_sentence' },

  // p3 — noun cards
  { tile: 'official-p3-r1c1.jpg', text: 'الطفل', category: 'noun' },
  { tile: 'official-p3-r1c2.jpg', text: 'الطلاب', category: 'noun' },
  { tile: 'official-p3-r1c3.jpg', text: 'الشجرة', category: 'noun' },
  { tile: 'official-p3-r1c4.jpg', text: 'السفينة', category: 'noun' },
  { tile: 'official-p3-r1c5.jpg', text: 'الدرس', category: 'noun' },
  { tile: 'official-p3-r2c1.jpg', text: 'التلميذ', category: 'noun' },
  { tile: 'official-p3-r2c2.jpg', text: 'البيت', category: 'noun' },
  { tile: 'official-p3-r2c3.jpg', text: 'البنت', category: 'noun' },
  { tile: 'official-p3-r2c4.jpg', text: 'المهندسون', category: 'noun' },
  { tile: 'official-p3-r2c5.jpg', text: 'المزارعون', category: 'noun' },
  { tile: 'official-p3-r3c1.jpg', text: 'المدرسة', category: 'noun' },
  { tile: 'official-p3-r3c2.jpg', text: 'الكرة', category: 'noun' },
  { tile: 'official-p3-r3c3.jpg', text: 'بين', category: 'noun' },
  { tile: 'official-p3-r3c4.jpg', text: 'القطة', category: 'noun' },
  { tile: 'official-p3-r3c5.jpg', text: 'العلماء', category: 'noun' },
  { tile: 'official-p3-r4c1.jpg', text: 'العصافير', category: 'noun' },
  { tile: 'official-p3-r4c2.jpg', text: 'الطائرة', category: 'noun' },
  { tile: 'official-p3-r4c3.jpg', text: 'الطالب', category: 'noun' },
  { tile: 'official-p3-r4c4.jpg', text: 'رائعة', category: 'noun' },
  { tile: 'official-p3-r4c5.jpg', text: 'جميلة', category: 'noun' },
  { tile: 'official-p3-r5c1.jpg', text: 'جمانة', category: 'noun' },
  { tile: 'official-p3-r5c2.jpg', text: 'تحت', category: 'noun' },
  { tile: 'official-p3-r5c3.jpg', text: 'أمام', category: 'noun' },
  { tile: 'official-p3-r5c4.jpg', text: 'الولد', category: 'noun' },
  { tile: 'official-p3-r5c5.jpg', text: 'طويلة', category: 'noun' },

  // p4 — nouns/verbs mixed
  { tile: 'official-p4-r1c1.jpg', text: 'واسعة', category: 'noun' },
  { tile: 'official-p4-r1c2.jpg', text: 'مكة', category: 'noun' },
  { tile: 'official-p4-r1c3.jpg', text: 'محمد', category: 'noun' },
  { tile: 'official-p4-r1c4.jpg', text: 'مثمرة', category: 'noun' },
  { tile: 'official-p4-r1c5.jpg', text: 'الكتاب', category: 'noun' },
  { tile: 'official-p4-r2c1.jpg', text: 'فوق', category: 'noun' },
  { tile: 'official-p4-r2c2.jpg', text: 'ركب', category: 'verb' },
  { tile: 'official-p4-r2c3.jpg', text: 'تنمو', category: 'verb' },
  { tile: 'official-p4-r2c4.jpg', text: 'تغرد', category: 'verb' },
  { tile: 'official-p4-r2c5.jpg', text: 'تطير', category: 'verb' },
  { tile: 'official-p4-r3c1.jpg', text: 'أحب', category: 'verb' },
  { tile: 'official-p4-r3c2.jpg', text: 'يرسم', category: 'verb' },
  { tile: 'official-p4-r3c3.jpg', text: 'أكل', category: 'verb' },
  { tile: 'official-p4-r3c4.jpg', text: 'قرأ', category: 'verb' },
  { tile: 'official-p4-r3c5.jpg', text: 'يصلي', category: 'verb' },
  { tile: 'official-p4-r4c1.jpg', text: 'يضطادون', category: 'verb' },
  { tile: 'official-p4-r4c2.jpg', text: 'سافر', category: 'verb' },
  { tile: 'official-p4-r4c3.jpg', text: 'ذاكر', category: 'verb' },
  { tile: 'official-p4-r4c4.jpg', text: 'جلس', category: 'verb' },
  { tile: 'official-p4-r4c5.jpg', text: 'مجتهد', category: 'noun' },
  { tile: 'official-p4-r5c1.jpg', text: 'فاز', category: 'verb' },
  { tile: 'official-p4-r5c2.jpg', text: 'يصوم', category: 'verb' },
  { tile: 'official-p4-r5c3.jpg', text: 'ينشرون', category: 'verb' },
  { tile: 'official-p4-r5c4.jpg', text: 'ينجح', category: 'verb' },
  { tile: 'official-p4-r5c5.jpg', text: 'يعقلون', category: 'verb' },

  // p5 — particles and a few nouns/verbs
  { tile: 'official-p5-r1c1.jpg', text: 'و', category: 'particle' },
  { tile: 'official-p5-r1c2.jpg', text: 'من', category: 'particle' },
  { tile: 'official-p5-r1c3.jpg', text: 'في', category: 'particle' },
  { tile: 'official-p5-r1c4.jpg', text: 'ف', category: 'particle' },
  { tile: 'official-p5-r1c5.jpg', text: 'عن', category: 'particle' },
  { tile: 'official-p5-r2c1.jpg', text: 'على', category: 'particle' },
  { tile: 'official-p5-r2c2.jpg', text: 'ثم', category: 'particle' },
  { tile: 'official-p5-r2c3.jpg', text: 'أو', category: 'particle' },
  { tile: 'official-p5-r2c4.jpg', text: 'إلى', category: 'particle' },
  { tile: 'official-p5-r2c5.jpg', text: 'ك', category: 'particle' },
  { tile: 'official-p5-r4c5.jpg', text: 'ل', category: 'particle' },
  { tile: 'official-p5-r5c1.jpg', text: 'ب', category: 'particle' },
  { tile: 'official-p5-r5c2.jpg', text: 'الأزهار', category: 'noun' },
  { tile: 'official-p5-r5c3.jpg', text: 'أعلى', category: 'noun' },
  { tile: 'official-p5-r5c4.jpg', text: 'أسفل', category: 'noun' },
  { tile: 'official-p5-r5c5.jpg', text: 'درس', category: 'verb' },
];

export const OFFICIAL_WORD_IMAGES: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const item of OFFICIAL_WORD_TILES) {
    const key = normalizeArabicKey(item.text);
    if (!map[key]) map[key] = TILE(item.tile);
  }
  // Existing bank aliases that include parenthetical hints.
  map[normalizeArabicKey('بِـ (الباء)')] = TILE('official-p5-r5c1.jpg');
  map[normalizeArabicKey('لَـ (اللام)')] = TILE('official-p5-r4c5.jpg');
  map[normalizeArabicKey('كَـ (الكاف)')] = TILE('official-p5-r2c5.jpg');
  map[normalizeArabicKey('فَـ (الفاء)')] = TILE('official-p5-r1c4.jpg');
  return map;
})();

export function getOfficialWordImage(text?: string): string | null {
  if (!text) return null;
  return OFFICIAL_WORD_IMAGES[normalizeArabicKey(text)] || null;
}

export function getOfficialShapeImage(shape: ShapeType): string | null {
  return OFFICIAL_SHAPE_IMAGES[shape] || null;
}
