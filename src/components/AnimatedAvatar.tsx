/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion, Variants } from 'motion/react';
import { AvatarAnimationState } from '../game/types';

interface AnimatedAvatarProps {
  avatar: string;
  level?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  state?: AvatarAnimationState;
  showSuccessGlow?: boolean;
  className?: string;
  onClick?: () => void;
}

const avatarVariants: Variants = {
  idle: {
    y: [0, -3, 0],
    scale: [1, 1.04, 1],
    transition: {
      duration: 3,
      repeat: Infinity,
      ease: 'easeInOut',
    },
  },
  bounce: {
    y: [0, -12, 0, -6, 0],
    rotate: [0, -6, 6, -3, 0],
    scale: [1, 1.15, 1],
    transition: {
      duration: 0.7,
      ease: 'easeOut',
    },
  },
  success: {
    scale: [1, 1.3, 1.12],
    rotate: [0, -12, 12, 0],
    transition: {
      duration: 0.8,
      ease: [0.175, 0.885, 0.32, 1.275],
    },
  },
  thinking: {
    rotate: [-4, 4, -4],
    transition: {
      duration: 1.5,
      repeat: Infinity,
      ease: 'easeInOut',
    },
  },
};

export const AnimatedAvatar: React.FC<AnimatedAvatarProps> = ({
  avatar,
  level,
  size = 'md',
  state = 'idle',
  showSuccessGlow = false,
  className = '',
  onClick,
}) => {
  const sizeMap = {
    sm: 'w-10 h-10 text-xl',
    md: 'w-13 h-13 sm:w-14 sm:h-14 text-2xl sm:text-3xl',
    lg: 'w-20 h-20 text-4xl',
    xl: 'w-26 h-26 text-5xl',
  }[size];

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      {/* Success aura ring */}
      {showSuccessGlow && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: [0.8, 0.2, 0.8], scale: [1, 1.35, 1] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-full bg-gradient-to-tr from-amber-400 to-purple-500 blur-md pointer-events-none"
        />
      )}

      {/* Avatar Container with Motion Variants */}
      <motion.div
        variants={avatarVariants}
        animate={state}
        whileHover={onClick ? { scale: 1.08 } : {}}
        whileTap={onClick ? { scale: 0.94 } : {}}
        onClick={onClick}
        className={`relative ${sizeMap} rounded-full flex items-center justify-center shadow-xl border-3 border-purple-400 bg-gradient-to-tr from-slate-900 via-indigo-950 to-purple-900 ${
          onClick ? 'cursor-pointer' : ''
        }`}
        style={{
          boxShadow: showSuccessGlow
            ? '0 0 25px rgba(234, 179, 8, 0.6), inset 0 0 15px rgba(168, 85, 247, 0.5)'
            : '0 8px 20px -4px rgba(0,0,0,0.5)',
        }}
      >
        <span className="select-none filter drop-shadow">{avatar}</span>

        {/* Success Star Sparkle */}
        {state === 'success' && (
          <motion.span
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: [0, 1.4, 1] }}
            exit={{ opacity: 0 }}
            className="absolute -top-2 -right-2 text-xl"
          >
            ⭐
          </motion.span>
        )}
      </motion.div>

      {/* Level Tag */}
      {level !== undefined && (
        <div className="absolute -bottom-1 -left-1 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full border border-yellow-200 shadow-md">
          م{level}
        </div>
      )}
    </div>
  );
};
