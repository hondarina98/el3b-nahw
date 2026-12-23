/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { ShapeCard, WordCard } from '../game/types';

interface ShapeCardViewProps {
  card: ShapeCard;
  isSelected?: boolean;
  isPlayable?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}

export const ShapeCardView: React.FC<ShapeCardViewProps> = ({
  card,
  isSelected = false,
  isPlayable = true,
  onClick,
  size = 'md',
  disabled = false,
}) => {
  const sizeClasses = {
    sm: 'w-16 h-22 text-[10px]',
    md: 'w-18 h-26 sm:w-22 sm:h-30 text-xs',
    lg: 'w-22 h-32 sm:w-26 sm:h-36 text-sm',
  }[size];

  // Render authentic geometric symbols based on physical card game
  const renderShapeSymbol = () => {
    switch (card.shape) {
      case 'small_triangle':
        return (
          <div className="flex flex-col items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-sm">
              <polygon points="50,15 90,85 10,85" fill="#EF4444" stroke="#B91C1C" strokeWidth="4" />
            </svg>
            <span className="font-extrabold text-red-700 mt-1 text-[11px] sm:text-xs">اسم</span>
          </div>
        );
      case 'big_triangle':
        return (
          <div className="flex flex-col items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-sm">
              <polygon points="50,10 95,90 5,90" fill="#DC2626" stroke="#991B1B" strokeWidth="5" />
            </svg>
            <span className="font-extrabold text-red-800 mt-0.5 text-[10px] sm:text-[11px]">جملة اسمية</span>
          </div>
        );
      case 'small_circle':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-amber-400 border-3 border-amber-600 shadow-sm" />
            <span className="font-extrabold text-amber-800 mt-1 text-[11px] sm:text-xs">فعل</span>
          </div>
        );
      case 'big_circle':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-500 border-4 border-amber-700 shadow-sm" />
            <span className="font-extrabold text-amber-900 mt-0.5 text-[10px] sm:text-[11px]">جملة فعلية</span>
          </div>
        );
      case 'square':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-blue-600 border-3 border-blue-800 shadow-sm" />
            <span className="font-extrabold text-blue-800 mt-1 text-[11px] sm:text-xs">حرف</span>
          </div>
        );
      case 'king':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-amber-400 via-yellow-300 to-amber-500 border-2 border-amber-600 flex items-center justify-center shadow-md relative">
              <span className="text-xl sm:text-2xl">👑</span>
              {card.usesLeft !== undefined && (
                <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow">
                  {card.usesLeft}x
                </span>
              )}
            </div>
            <span className="font-black text-amber-800 mt-0.5 text-[11px]">المَلِك</span>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-[8px] bg-amber-100 text-amber-900 font-bold px-1 rounded-full border border-amber-300">
                +2
              </span>
              <span className="text-[8px] bg-yellow-200 text-amber-950 font-black px-1 rounded-full border border-amber-400">
                {card.usesLeft === 1 ? 'استخدام أخير' : 'استخدامان'}
              </span>
            </div>
          </div>
        );
      case 'wazir':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-tr from-purple-500 via-fuchsia-400 to-indigo-600 border-2 border-purple-700 flex items-center justify-center shadow-md">
              <span className="text-xl sm:text-2xl">📜</span>
            </div>
            <span className="font-black text-purple-800 mt-1 text-[11px]">الوَزِير</span>
            <span className="text-[9px] bg-purple-100 text-purple-800 font-bold px-1.5 rounded-full border border-purple-300">
              +2
            </span>
          </div>
        );
    }
  };

  return (
    <motion.button
      type="button"
      whileHover={!disabled ? { scale: 1.05, y: -3 } : {}}
      whileTap={!disabled ? { scale: 0.95 } : {}}
      animate={isSelected ? { y: -8, scale: 1.06 } : { y: 0, scale: 1 }}
      onClick={!disabled ? onClick : undefined}
      disabled={disabled}
      className={`relative ${sizeClasses} rounded-xl bg-white text-slate-800 flex flex-col items-center justify-between p-1.5 transition-all cursor-pointer border-2 sm:border-3 select-none shadow-md ${
        isSelected
          ? 'ring-4 ring-emerald-400 border-emerald-500 z-30 shadow-xl'
          : isPlayable
          ? 'border-purple-600/70 hover:border-purple-600'
          : 'border-slate-300 opacity-60'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      {/* Mini brand watermark */}
      <div className="w-full flex items-center justify-between px-0.5">
        <span className="text-[8px] font-black text-purple-700 tracking-tight">العب نحو</span>
        {card.bonusPoints && (
          <span className="w-3.5 h-3.5 rounded-full bg-amber-400 text-[8px] font-black flex items-center justify-center text-amber-950">
            ★
          </span>
        )}
      </div>

      {/* Center Shape */}
      <div className="my-auto">{renderShapeSymbol()}</div>

      {/* Subtle indicator */}
      <div className="w-full text-center text-[8px] text-slate-400 font-medium pb-0.5">
        كارت شكل
      </div>
    </motion.button>
  );
};

interface WordCardViewProps {
  card: WordCard;
  isTargetable?: boolean;
  isSelected?: boolean;
  isHovered?: boolean;
  showCategoryHint?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
}

export const WordCardView: React.FC<WordCardViewProps> = ({
  card,
  isTargetable = true,
  isSelected = false,
  showCategoryHint = false,
  onClick,
  disabled = false,
}) => {
  const textLength = card.text.length;
  // Multi-tier auto-responsive font sizing (fits words and long sentences without truncation)
  const fontClass =
    textLength > 32
      ? 'text-[9px] sm:text-[10.5px] leading-3'
      : textLength > 22
      ? 'text-[10.5px] sm:text-xs leading-3.5'
      : textLength > 14
      ? 'text-xs sm:text-sm leading-snug'
      : 'text-sm sm:text-base leading-snug';

  return (
    <motion.button
      type="button"
      whileHover={!disabled ? { scale: 1.03, y: -2 } : {}}
      whileTap={!disabled ? { scale: 0.97 } : {}}
      onClick={!disabled ? onClick : undefined}
      disabled={disabled}
      className={`relative w-full min-h-[5.5rem] h-22 sm:h-26 md:h-28 rounded-xl bg-white border-2 text-slate-800 flex flex-col justify-between p-1.5 sm:p-2 transition-all text-center shadow-md select-none ${
        isSelected
          ? 'border-emerald-500 ring-3 ring-emerald-300 shadow-xl'
          : isTargetable
          ? 'border-indigo-400 hover:border-indigo-600 hover:shadow-lg'
          : 'border-slate-300'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      {/* Top Header */}
      <div className="w-full flex items-center justify-between border-b border-slate-100 pb-0.5 shrink-0">
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
          <span className="text-[8px] sm:text-[9px] font-bold text-purple-700">العب نحو</span>
        </div>
        <span className="text-[7px] sm:text-[8px] text-slate-400 font-mono">1 نقطة</span>
      </div>

      {/* Main Arabic Word or Sentence - Fully readable with dynamic auto-sizing and zero truncation */}
      <div className="my-auto py-0.5 flex flex-col justify-center items-center text-center px-0.5 w-full flex-1 overflow-hidden">
        <span
          className={`${fontClass} font-black text-slate-900 break-words w-full text-center px-0.5`}
          style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
        >
          {card.text}
        </span>
        {card.subText && (
          <span className="text-[8px] sm:text-[9px] text-purple-700/80 font-bold mt-0.5 block truncate max-w-full">
            {card.subText.includes('+') ||
            card.subText.includes('فعل') ||
            card.subText.includes('مبتدأ') ||
            card.subText.includes('حرف') ||
            card.subText.includes('اسم')
              ? '(تلميح)'
              : card.subText}
          </span>
        )}
      </div>

      {/* Bottom Footer - Clean instruction, no spoilers */}
      <div className="w-full flex items-center justify-center pt-0.5 border-t border-slate-100 shrink-0">
        <span className="text-[7px] sm:text-[8px] text-slate-400 font-medium">
          {isTargetable ? 'انقر للمطابقة' : 'بطاقة أرضية'}
        </span>
      </div>
    </motion.button>
  );
};


export const CardBankDeckView: React.FC<{
  type: 'word' | 'shape';
  remainingCount: number;
  onDraw?: () => void;
  canDraw?: boolean;
}> = ({ type, remainingCount, onDraw, canDraw = false }) => {
  const isWord = type === 'word';
  const title = isWord ? 'بنك الكلمات' : 'بنك الأشكال';
  const subtitle = isWord ? '٨ بالأرض' : 'اسحب عند الحاجة';

  return (
    <div className="flex flex-col items-center">
      <motion.button
        type="button"
        whileHover={canDraw ? { scale: 1.04 } : {}}
        whileTap={canDraw ? { scale: 0.96 } : {}}
        onClick={canDraw ? onDraw : undefined}
        disabled={!canDraw || remainingCount <= 0}
        className={`relative w-15 h-20 sm:w-22 sm:h-28 rounded-2xl flex flex-col items-center justify-center p-1.5 sm:p-2 text-white border-2 select-none transition-all ${
          isWord
            ? 'bg-gradient-to-br from-cyan-600 via-teal-700 to-blue-800 border-cyan-400 shadow-md'
            : 'bg-gradient-to-br from-purple-700 via-fuchsia-700 to-purple-900 border-purple-400 shadow-md'
        } ${
          canDraw
            ? 'ring-3 ring-amber-400 cursor-pointer shadow-amber-500/20'
            : 'cursor-default opacity-90'
        }`}
      >
        <div className="w-6 h-6 sm:w-9 sm:h-9 rounded-full bg-white/15 flex items-center justify-center border border-white/30 mb-0.5">
          <span className="text-sm sm:text-lg">{isWord ? '📖' : '🔷'}</span>
        </div>
        <span className="text-[9px] sm:text-xs font-black drop-shadow">{title}</span>
        <span className="text-[8px] sm:text-[9px] text-white/90 mt-0.5 font-bold bg-black/30 px-1 py-0.2 rounded-full">
          {remainingCount}
        </span>

        {canDraw && (
          <div className="absolute -top-2 -right-1 bg-amber-400 text-slate-950 text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded-full shadow border border-amber-200">
            اسحب
          </div>
        )}
      </motion.button>
      <span className="text-[8px] sm:text-[9px] text-slate-400 mt-0.5 font-medium">{subtitle}</span>
    </div>
  );
};

