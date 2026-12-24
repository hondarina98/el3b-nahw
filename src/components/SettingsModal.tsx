/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Settings, Volume2, Vibrate, Sparkles, BatteryCharging } from 'lucide-react';
import { GameSettings } from '../game/types';
import { Modal, Toggle } from './ui/Primitives';
import { soundManager } from '../utils/sound';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (newSettings: Partial<GameSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, settings, onUpdateSettings }) => {
  const rows: Array<{
    key: keyof GameSettings;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    { key: 'soundEnabled', title: 'المؤثرات الصوتية', desc: 'أصوات سحب البطاقات والمطابقة والفوز', icon: <Volume2 size={18} className="text-[#6d28d9]" /> },
    { key: 'hapticsEnabled', title: 'الاهتزاز اللمسي', desc: 'ردود فعل لمسية على الهواتف المدعومة', icon: <Vibrate size={18} className="text-[#0b8484]" /> },
    { key: 'reduceMotion', title: 'تقليل الحركة', desc: 'تعطيل حركات البطاقات والمؤثرات الانفجارية', icon: <Sparkles size={18} className="text-[#d9368f]" /> },
    { key: 'batterySaver', title: 'توفير البطارية', desc: 'تقليل الجسيمات والمؤثرات لتجربة أخف', icon: <BatteryCharging size={18} className="text-[#b45309]" /> },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="الإعدادات"
      subtitle="تحكم في الصوت والاهتزاز والحركة. تُحفظ الإعدادات على هذا الجهاز."
      icon={<Settings size={22} />}
      size="sm"
    >
      <div className="space-y-2.5">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-3 rounded-2xl border border-[#eee5f8] bg-[#faf7ff] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white border border-[#e9dff5] flex items-center justify-center shrink-0">{row.icon}</span>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#2b1b4f]">{row.title}</div>
                <div className="text-[11px] font-bold text-[#857b98] leading-snug">{row.desc}</div>
              </div>
            </div>
            <Toggle
              checked={!!settings[row.key]}
              label={row.title}
              onChange={(v) => {
                onUpdateSettings({ [row.key]: v });
                if (row.key === 'soundEnabled') soundManager.setSoundEnabled(v);
                if (row.key === 'hapticsEnabled') soundManager.setHapticsEnabled(v);
                soundManager.playCardSelect();
              }}
            />
          </div>
        ))}
        <p className="text-[10px] font-bold text-[#857b98] leading-relaxed text-center pt-1">
          يحترم التطبيق أيضاً إعداد نظام التشغيل «تقليل الحركة» تلقائياً.
        </p>
      </div>
    </Modal>
  );
};
