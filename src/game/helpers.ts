/**
 * Small mapping helpers shared by UI components.
 */

import { GrammarCategory, ShapeType } from './types';
import { CATEGORY_META, SHAPE_CARDS_DEFINITIONS } from './data';

export function categoryMeta(category: GrammarCategory) {
  return CATEGORY_META.find((m) => m.id === category) || CATEGORY_META[0];
}

export function categoryLabel(category: GrammarCategory): string {
  return categoryMeta(category).label;
}

export function shapeForCategory(category: GrammarCategory): ShapeType {
  switch (category) {
    case 'noun':
      return 'small_triangle';
    case 'verb':
      return 'small_circle';
    case 'particle':
      return 'square';
    case 'nominal_sentence':
      return 'big_triangle';
    case 'verbal_sentence':
      return 'big_circle';
    default:
      return 'small_triangle';
  }
}

export function shapeLabel(shape: ShapeType): string {
  return SHAPE_CARDS_DEFINITIONS.find((s) => s.shape === shape)?.label || shape;
}

export function categoryForShape(shape: ShapeType): GrammarCategory | null {
  switch (shape) {
    case 'small_triangle':
      return 'noun';
    case 'big_triangle':
      return 'nominal_sentence';
    case 'small_circle':
      return 'verb';
    case 'big_circle':
      return 'verbal_sentence';
    case 'square':
      return 'particle';
    default:
      return null;
  }
}

export function formatArabicNumber(n: number): string {
  try {
    return Number(n || 0).toLocaleString('ar-EG');
  } catch {
    return String(n || 0);
  }
}
