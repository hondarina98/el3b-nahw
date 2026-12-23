/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { GameSettings } from '../game/types';
import { soundManager } from '../utils/sound';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (newSettings: Partial<GameSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
}) => {
  if (!isOpen) return null;

  const toggle = (key: keyof GameSettings) => {
    const newVal = !settings[key];
    onUpdateSettings({ [key]: newVal });
    if (key === 'soundEnabled') soundManager.setSoundEnabled(newVal as boolean);
    if (key === 'hapticsEnabled') soundManager.setHapticsEnabled(newVal as boolean);
    soundManager.playCardSelect();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-sm bg-slate-900 border-2 border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 p-5 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span className="text-2xl">⚙️</span>
            <div>
              <h3 className="text-lg font-black">إعدادات اللعبة</h3>
              <p className="text-xs text-slate-400">التحكم في الصوت والاهتزاز اللمسي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content: ONLY Sound and Haptics */}
        <div className="p-5 space-y-3.5">
          {/* Sound */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-800/70 border border-slate-700">
            <div>
              <span className="font-bold text-white text-sm block">المؤثرات الصوتية</span>
              <span className="text-xs text-slate-400">أصوات سحب الكروت ورنين المطابقة</span>
            </div>
            <button
              type="button"
              onClick={() => toggle('soundEnabled')}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer ${
                settings.soundEnabled ? 'bg-purple-600' : 'bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.soundEnabled ? 'translate-x-0' : '-translate-x-5'
                }`}
              />
            </button>
          </div>

          {/* Haptics */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-800/70 border border-slate-700">
            <div>
              <span className="font-bold text-white text-sm block">الاهتزاز اللمسي (Haptic)</span>
              <span className="text-xs text-slate-400">ردود فعل حركية عند لمس البطاقات</span>
            </div>
            <button
              type="button"
              onClick={() => toggle('hapticsEnabled')}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer ${
                settings.hapticsEnabled ? 'bg-purple-600' : 'bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.hapticsEnabled ? 'translate-x-0' : '-translate-x-5'
                }`}
              />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
