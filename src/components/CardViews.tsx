/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified game-card components modelled on the physical "العب نحو" deck:
 * - Front: white card, double plum frame, floral corner mark, large colored
 *   grammar shape + Arabic label (shape cards) or the word/sentence (word cards).
 * - Back: flowing teal / plum / orange blobs with the العب نحو logo in the centre.
 */

import React from 'react';
import { motion } from 'motion/react';
import { ShapeCard, WordCard, ShapeType, GameSettingsCardTheme } from '../game/types';
import { LOGO_SRC, LOGO_SMALL_SRC } from './ui/Primitives';
import { getOfficialShapeImage, getOfficialWordImage } from '../game/officialCards';

/** Selected card skin (classic / modern / cosmic). Only the BACK and surface accents change; the official front face never changes. */
export const CardThemeContext = React.createContext<GameSettingsCardTheme>('classic');

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'auto' | 'hand' | 'bank';

const WIDTH_CLASS: Record<CardSize, string> = {
  xs: 'w-[74px]',
  sm: 'w-[92px] sm:w-[108px]',
  md: 'w-[112px] sm:w-[132px]',
  lg: 'w-[150px] sm:w-[176px]',
  xl: 'w-[190px] sm:w-[220px]',
  auto: 'w-full',
  hand: 'w-[76px] sm:w-[102px] md:w-[114px]',
  bank: 'w-[62px] sm:w-[88px] md:w-[100px]',
};

/* ------------------------------------------------------------------ */
/* Decorative pieces                                                   */
/* ------------------------------------------------------------------ */

export const CardOrnament: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 40 34" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
    <path d="M6 24c5-2 9-6 11-11" stroke="#5cc9d6" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M30 27c-4-4-6-9-6-14" stroke="#84cc16" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <circle cx="19" cy="12" r="6.5" fill="#d9368f" />
    <circle cx="27" cy="15" r="5" fill="#a855f7" />
    <circle cx="12" cy="17" r="4.8" fill="#c084fc" />
    <circle cx="21" cy="21" r="4.4" fill="#ec4899" />
    <circle cx="19" cy="12" r="2.2" fill="#fde68a" />
    <circle cx="29" cy="8" r="2" fill="#5cc9d6" />
    <circle cx="9" cy="10" r="1.8" fill="#84cc16" />
  </svg>
);

/**
 * Card back skins. The front face is always the official printed design.
 * - classic: official clean white back (card-back-clean.jpg)
 * - modern: official teal variant (right half of the supplied design sheet)
 * - cosmic: CSS aurora/stars skin using the official logo (no official cosmic artwork exists)
 */
export const CardBackArt: React.FC<{ theme?: GameSettingsCardTheme }> = ({ theme }) => {
  const ctxTheme = React.useContext(CardThemeContext);
  const active = theme || ctxTheme;
  if (active === 'modern') {
    return (
      <div className="absolute inset-0 bg-[#0f5f68]" aria-hidden="true" data-card-back="modern">
        <div
          className="absolute inset-0 bg-no-repeat"
          style={{
            backgroundImage: 'url(/assets/cards/card-back-official.jpeg)',
            backgroundSize: '200% 100%',
            backgroundPosition: 'right center',
          }}
        />
      </div>
    );
  }
  if (active === 'cosmic') {
    return (
      <div className="absolute inset-0 card-back-cosmic overflow-hidden" aria-hidden="true" data-card-back="cosmic">
        <span className="absolute top-[12%] right-[14%] w-1.5 h-1.5 rounded-full bg-white/90" />
        <span className="absolute top-[22%] left-[16%] w-1 h-1 rounded-full bg-[#fde68a]" />
        <span className="absolute bottom-[24%] right-[20%] w-1 h-1 rounded-full bg-white/80" />
        <span className="absolute bottom-[14%] left-[26%] w-1.5 h-1.5 rounded-full bg-[#f0abfc]" />
        <span className="absolute top-[46%] left-[8%] w-1 h-1 rounded-full bg-white/70" />
        <img
          src={LOGO_SRC}
          alt=""
          draggable={false}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[62%] object-contain drop-shadow-[0_0_12px_rgba(196,181,253,0.55)]"
        />
      </div>
    );
  }
  return (
    <div className="absolute inset-0 bg-white" aria-hidden="true" data-card-back="classic">
      <img
        src="/assets/cards/card-back-clean.jpg"
        alt=""
        draggable={false}
        className="w-full h-full object-cover select-none pointer-events-none"
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Shape glyphs                                                        */
/* ------------------------------------------------------------------ */

export const ShapeGlyph: React.FC<{ shape: ShapeType; className?: string }> = ({ shape, className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  const gId = (prefix: string) => `${prefix}_${uid}`;

  switch (shape) {
    case 'small_triangle': {
      const id = gId('gTriS');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f05252" />
              <stop offset="100%" stopColor="#d32323" />
            </linearGradient>
          </defs>
          <polygon points="50,20 84,82 16,82" fill={`url(#${id})`} stroke="#c81e1e" strokeWidth="9" strokeLinejoin="round" />
        </svg>
      );
    }
    case 'big_triangle': {
      const id = gId('gTriB');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e04343" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
          </defs>
          <polygon points="50,8 95,90 5,90" fill={`url(#${id})`} stroke="#991b1b" strokeWidth="10" strokeLinejoin="round" />
        </svg>
      );
    }
    case 'small_circle': {
      const id = gId('gCirS');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={id} cx="38%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#ffd24a" />
              <stop offset="100%" stopColor="#f5a623" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="33" fill={`url(#${id})`} stroke="#e08e0b" strokeWidth="4" />
        </svg>
      );
    }
    case 'big_circle': {
      const id = gId('gCirB');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={id} cx="38%" cy="30%" r="78%">
              <stop offset="0%" stopColor="#ffcf3f" />
              <stop offset="100%" stopColor="#f09a0e" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="44" fill={`url(#${id})`} stroke="#d97706" strokeWidth="4" />
        </svg>
      );
    }
    case 'square': {
      const id = gId('gSq');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6b96f0" />
              <stop offset="100%" stopColor="#4169d8" />
            </linearGradient>
          </defs>
          <rect x="22" y="22" width="56" height="56" rx="13" fill={`url(#${id})`} stroke="#3557bc" strokeWidth="4" />
        </svg>
      );
    }
    case 'king': {
      const id = gId('gKing');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#f5b324" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <ellipse cx="50" cy="76" rx="32" ry="7" fill="#6d28d9" opacity="0.14" />
          <path d="M20 70 L14 32 L34 46 L50 18 L66 46 L86 32 L80 70 Z" fill={`url(#${id})`} stroke="#b45309" strokeWidth="4" strokeLinejoin="round" />
          <rect x="21" y="68" width="58" height="10" rx="5" fill="#f5b324" stroke="#b45309" strokeWidth="3.5" />
          <circle cx="50" cy="14" r="5" fill="#d9368f" stroke="#9d174d" strokeWidth="2" />
          <circle cx="14" cy="30" r="4" fill="#6d28d9" />
          <circle cx="86" cy="30" r="4" fill="#6d28d9" />
          <circle cx="36" cy="58" r="3.4" fill="#dc2626" />
          <circle cx="64" cy="58" r="3.4" fill="#0ea5a5" />
        </svg>
      );
    }
    case 'wazir': {
      const id = gId('gWazir');
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
          </defs>
          <ellipse cx="50" cy="78" rx="30" ry="6.5" fill="#64748b" opacity="0.16" />
          <path d="M50 14 L78 32 L82 60 L50 86 L18 60 L22 32 Z" fill={`url(#${id})`} stroke="#475569" strokeWidth="4" strokeLinejoin="round" />
          <path d="M50 28 L64 43 L50 62 L36 43 Z" fill="#f8fafc" stroke="#64748b" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="50" cy="43" r="4.5" fill="#0ea5a5" />
          <path d="M24 66 C20 70 18 74 18 78 M76 66 C80 70 82 74 82 78" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </svg>
      );
    }
    default:
      return null;
  }
};

/* ------------------------------------------------------------------ */
/* Word card front                                                     */
/* ------------------------------------------------------------------ */

function wordFontSize(text: string): string {
  const len = [...text].length;
  if (len <= 8) return 'clamp(12px, 16cqw, 34px)';
  if (len <= 14) return 'clamp(10px, 11.5cqw, 26px)';
  if (len <= 24) return 'clamp(9px, 8.4cqw, 19px)';
  return 'clamp(8px, 6.9cqw, 16px)';
}

interface WordCardViewProps {
  card: WordCard;
  isTargetable?: boolean;
  isSelected?: boolean;
  showCategoryHint?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  size?: CardSize;
  mismatch?: boolean;
  className?: string;
}

export const WordCardView: React.FC<WordCardViewProps> = ({
  card,
  isTargetable = true,
  isSelected = false,
  showCategoryHint = false,
  onClick,
  disabled = false,
  size = 'md',
  mismatch = false,
  className = '',
}) => {
  const hidden = !!card.hidden;
  const interactive = !disabled && !!onClick;
  const officialImage = hidden ? null : getOfficialWordImage(card.text);
  return (
    <motion.button
      type="button"
      whileTap={interactive ? { scale: 0.96 } : undefined}
      onClick={interactive ? onClick : undefined}
      disabled={disabled}
      aria-label={hidden ? 'بطاقة كلمة مخفية' : `كلمة: ${card.text}`}
      className={`playing-card ${WIDTH_CLASS[size]} text-right ${officialImage ? 'official-card' : ''} ${isSelected ? 'playing-card--selected' : ''} ${
        isTargetable && !disabled ? 'playing-card--playable cursor-pointer' : ''
      } ${disabled ? 'playing-card--disabled' : ''} ${mismatch ? 'playing-card--mismatch' : ''} ${className}`}
    >
      {hidden ? (
        <CardBackArt />
      ) : officialImage ? (
        <img
          src={officialImage}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="official-card-face select-none pointer-events-none"
        />
      ) : (
        <>
          <span className="playing-card__frame" />
          <img
            src={LOGO_SMALL_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute top-[5%] right-[5.5%] w-[22%] object-contain z-10 select-none pointer-events-none"
          />
          <div className="absolute inset-[10%_8%_7%_8%] flex flex-col items-center justify-center text-center">
            <span
              className="font-black w-full"
              style={{
                color: '#0f7f95',
                fontSize: wordFontSize(card.text),
                lineHeight: 1.45,
                wordBreak: 'break-word',
                overflowWrap: 'anywhere',
              }}
            >
              {card.text}
            </span>
            {showCategoryHint && card.subText && (
              <span className="mt-1 text-[clamp(7px,4.2cqw,11px)] font-bold text-[#0d7488] leading-tight">
                {card.subText}
              </span>
            )}
          </div>
        </>
      )}
    </motion.button>
  );
};

/* ------------------------------------------------------------------ */
/* Shape card front                                                    */
/* ------------------------------------------------------------------ */

interface ShapeCardViewProps {
  card: ShapeCard;
  isSelected?: boolean;
  isPlayable?: boolean;
  onClick?: () => void;
  size?: CardSize;
  disabled?: boolean;
  className?: string;
}

const SHAPE_LABEL: Record<ShapeType, string> = {
  small_triangle: 'اسم',
  big_triangle: 'جملة اسمية',
  small_circle: 'فعل',
  big_circle: 'جملة فعلية',
  square: 'حرف',
  king: 'جوكر ذهبي (ملك)',
  wazir: 'جوكر فضي (وزير)',
};

/** Extra shape+text markers shown only when color-blind mode is enabled (never rely on color alone). */
export const CB_MARKER: Record<ShapeType, string> = {
  small_triangle: '▲ اسم',
  big_triangle: '▲▲ جملة',
  small_circle: '● فعل',
  big_circle: '●● جملة',
  square: '■ حرف',
  king: '★ ملك',
  wazir: '◆ وزير',
};

export const ShapeCardView: React.FC<ShapeCardViewProps> = ({
  card,
  isSelected = false,
  isPlayable = true,
  onClick,
  size = 'md',
  disabled = false,
  className = '',
}) => {
  const isJoker = card.shape === 'king' || card.shape === 'wazir';
  const label = SHAPE_LABEL[card.shape] || card.label;
  const interactive = !disabled && !!onClick;
  const officialImage = getOfficialShapeImage(card.shape);
  return (
    <motion.button
      type="button"
      whileTap={interactive ? { scale: 0.95 } : undefined}
      onClick={interactive ? onClick : undefined}
      disabled={disabled}
      aria-label={`بطاقة شكل: ${label}${card.bonusPoints ? `، ${card.bonusPoints} نقاط إضافية` : ''}`}
      aria-pressed={isSelected}
      data-shape={card.shape}
      className={`playing-card ${officialImage ? 'official-card' : ''} ${WIDTH_CLASS[size]} ${isSelected ? 'playing-card--selected' : ''} ${
        isPlayable && !disabled ? 'playing-card--playable cursor-pointer' : ''
      } ${disabled ? 'playing-card--disabled' : ''} ${className}`}
    >
      {officialImage ? (
        <img
          src={officialImage}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="official-card-face select-none pointer-events-none"
        />
      ) : (
        <>
          <span className="playing-card__frame" />
          <img
            src={LOGO_SMALL_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute top-[5%] right-[5.5%] w-[22%] object-contain z-10 select-none pointer-events-none"
          />
          <div className="absolute inset-[11%_9%_8%_9%] flex flex-col items-center justify-center text-center">
            <ShapeGlyph shape={card.shape} className={`shrink-0 ${isJoker ? 'w-[48%]' : 'w-[56%]'} max-h-[52%] drop-shadow-sm`} />
            <span
              className="font-black text-[#28306b] mt-[4%] leading-tight whitespace-nowrap"
              style={{ fontSize: card.shape === 'big_triangle' || card.shape === 'big_circle' ? 'clamp(10px, 8.2cqw, 18px)' : 'clamp(11px, 10.5cqw, 22px)' }}
            >
              {label}
            </span>
            <span className="mt-[2%] text-[#8b80a3] font-bold" style={{ fontSize: 'clamp(6px, 4.6cqw, 10px)' }}>
              بطاقة شكل
            </span>
          </div>
        </>
      )}
      <span className={`card-cb-marker ${card.shape === 'king' ? 'top-[22%]' : 'top-[8%]'}`} aria-hidden="true">
        {CB_MARKER[card.shape]}
      </span>
    </motion.button>
  );
};

/* ------------------------------------------------------------------ */
/* Card back + bank deck                                               */
/* ------------------------------------------------------------------ */

export const CardBackView: React.FC<{
  size?: CardSize;
  className?: string;
  children?: React.ReactNode;
  themeOverride?: GameSettingsCardTheme;
  label?: string;
}> = ({ size = 'md', className = '', children, themeOverride, label }) => (
  <div className={`playing-card ${WIDTH_CLASS[size]} ${className}`} role={label ? 'img' : undefined} aria-label={label}>
    <CardBackArt theme={themeOverride} />
    {children}
  </div>
);

export const CardBankDeckView: React.FC<{
  type: 'word' | 'shape';
  remainingCount: number;
  onDraw?: () => void;
  canDraw?: boolean;
  size?: CardSize;
}> = ({ type, remainingCount, onDraw, canDraw = false, size = 'md' }) => {
  const isWord = type === 'word';
  const title = isWord ? 'بنك الكلمات' : 'بنك الأشكال';
  return (
    <div className="flex flex-col items-center gap-1">
      <motion.button
        type="button"
        whileHover={canDraw ? { y: -4 } : undefined}
        whileTap={canDraw ? { scale: 0.97 } : undefined}
        onClick={canDraw ? onDraw : undefined}
        disabled={!canDraw || remainingCount <= 0}
        title={isWord ? 'بنك الكلمات: تُسحب منه دفعة من 8 كروت عند إفراغ الأرض' : canDraw ? 'اسحب بطاقة شكل من البنك' : 'بنك الأشكال'}
        aria-label={`${title}، متبقٍ ${remainingCount}${canDraw ? '، اضغط للسحب' : ''}`}
        className={`playing-card ${WIDTH_CLASS[size]} ${
          canDraw ? 'ring-4 ring-[#0ea5a5] cursor-pointer playing-card--playable' : remainingCount <= 0 ? 'opacity-60' : ''
        }`}
      >
        <CardBackArt />
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-0.5 pb-[6%] pt-2 bg-gradient-to-t from-[#2b1b4f]/85 via-[#2b1b4f]/45 to-transparent">
          <span className="text-white font-black leading-tight" style={{ fontSize: 'clamp(8px, 6.5cqw, 13px)' }}>
            {title}
          </span>
          <span className="rounded-full bg-white/95 text-[#4c1d95] font-black px-2 leading-tight" style={{ fontSize: 'clamp(8px, 6.5cqw, 13px)' }}>
            {remainingCount}
          </span>
        </div>
        {canDraw && remainingCount > 0 && (
          <span className="absolute top-2 left-1/2 -translate-x-1/2 z-20 rounded-full bg-[#0ea5a5] text-white text-[10px] font-black px-2 py-0.5 shadow whitespace-nowrap">
            اسحب
          </span>
        )}
      </motion.button>
      <span className="text-[10px] sm:text-[11px] text-[#6e6483] font-bold text-center leading-tight max-w-[110px]">
        {isWord ? 'دفعات من 8 كروت' : 'انقر عند الحاجة'}
      </span>
    </div>
  );
};

export { SHAPE_LABEL, LOGO_SRC };
