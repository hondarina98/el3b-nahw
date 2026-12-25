/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Settings, Volume2, Vibrate, Sparkles, BatteryCharging, Moon, Eye, Lightbulb, Lock, Check, Palette } from 'lucide-react';
import { GameSettings, GameSettingsCardTheme, UserProfile } from '../game/types';
import { Modal, Toggle, Alert, Spinner } from './ui/Primitives';
import { soundManager } from '../utils/sound';
import { CardBackView } from './CardViews';
import { updateProfileApi } from '../utils/auth';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (newSettings: Partial<GameSettings>) => void;
  userProfile?: UserProfile;
  onUserUpdated?: (user: UserProfile) => void;
  onOpenShop?: () => void;
}

const CARD_THEMES: Array<{ id: GameSettingsCardTheme; title: string; desc: string; skin: string; priceHint: string }> = [
  { id: 'classic', title: 'كلاسيكي', desc: 'الظهر الورقي الرسمي الأبيض — وجه البطاقة الرسمي ثابت دائماً', skin: 'skin_classic', priceHint: 'متاح للجميع' },
  { id: 'modern', title: 'عصري', desc: 'الظهر التركوازي الرسمي من تصميم الكروت، مع لمسة تركوازية للواجهة', skin: 'skin_modern', priceHint: '500 عملة في المتجر' },
  { id: 'cosmic', title: 'مجري', desc: 'خلفية كوزميك داكنة مع الشعار الرسمي — لا يغيّر وجه البطاقة', skin: 'skin_cosmic', priceHint: '700 عملة في المتجر' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  userProfile,
  onUserUpdated,
  onOpenShop,
}) => {
  const [themeBusy, setThemeBusy] = useState<GameSettingsCardTheme | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setToast(null);
      setThemeBusy(null);
    }
  }, [isOpen]);

  const rows: Array<{
    key: keyof GameSettings;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    { key: 'soundEnabled', title: 'المؤثرات الصوتية', desc: 'أصوات سحب البطاقات والمطابقة والفوز', icon: <Volume2 size={18} className="text-[#6d28d9]" /> },
    { key: 'hapticsEnabled', title: 'الاهتزاز اللمسي', desc: 'ردود فعل لمسية على الهواتف المدعومة', icon: <Vibrate size={18} className="text-[#0b8484]" /> },
    { key: 'showHints', title: 'إظهار التلميحات', desc: 'عرض تلميحات نحوية إضافية على الكلمات أثناء اللعب', icon: <Lightbulb size={18} className="text-[#d97706]" /> },
    { key: 'colorBlindMode', title: 'وضع عمى الألوان', desc: 'إضافة رموز شكلية ونصية على بطاقات الأشكال بجانب الألوان', icon: <Eye size={18} className="text-[#0ea5a5]" /> },
    { key: 'darkMode', title: 'الوضع الداكن', desc: 'تعتيم الخلفيات والواجهات مع الحفاظ على ألوان البطاقة الورقية الرسمية', icon: <Moon size={18} className="text-[#4c1d95]" /> },
    { key: 'reduceMotion', title: 'تقليل الحركة', desc: 'تعطيل حركات البطاقات والمؤثرات الانفجارية', icon: <Sparkles size={18} className="text-[#d9368f]" /> },
    { key: 'batterySaver', title: 'توفير البطارية', desc: 'تقليل الجسيمات والمؤثرات لتجربة أخف', icon: <BatteryCharging size={18} className="text-[#b45309]" /> },
  ];

  const ownedSkins = userProfile?.unlockedSkins || ['skin_classic'];
  const isAdmin = !!userProfile?.isAdmin;

  const handleSelectTheme = async (theme: (typeof CARD_THEMES)[number]) => {
    setError(null);
    setToast(null);
    const owned = isAdmin || theme.id === 'classic' || ownedSkins.includes(theme.skin);
    if (!owned) {
      setError(`ثيم «${theme.title}» غير مملوك لحسابك (${theme.priceHint}). اشترِه من المتجر ثم فعّله من هنا.`);
      return;
    }
    if (settings.cardTheme === theme.id) return;
    if (!userProfile) {
      onUpdateSettings({ cardTheme: theme.id });
      setToast(`تم تفعيل ثيم «${theme.title}».`);
      return;
    }
    setThemeBusy(theme.id);
    const res = await updateProfileApi({ selectedCardBack: theme.skin });
    setThemeBusy(null);
    if (res.success && res.user) {
      onUserUpdated?.(res.user);
      onUpdateSettings({ cardTheme: theme.id });
      setToast(`تم تفعيل ثيم «${theme.title}» وحفظه في حسابك.`);
    } else {
      setError(res.error || 'تعذر حفظ الثيم في الحساب. تحقق من الاتصال ثم حاول مجدداً.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="الإعدادات"
      subtitle="تُطبَّق التغييرات فوراً وتُحفظ على هذا الجهاز؛ الثيم يُحفظ أيضاً في حسابك."
      icon={<Settings size={22} />}
      size="md"
    >
      <div className="space-y-4">
        {error && <Alert type="error">{error}</Alert>}
        {toast && <Alert type="success">{toast}</Alert>}

        {/* Card themes with live previews */}
        <div className="rounded-2xl border border-[#eee5f8] bg-[#faf7ff] p-3.5">
          <div className="flex items-center gap-2 mb-1">
            <Palette size={17} className="text-[#6d28d9]" />
            <h3 className="text-sm font-extrabold text-[#2b1b4f]">ثيم ظهر البطاقات</h3>
          </div>
          <p className="text-[11px] font-bold text-[#857b98] leading-relaxed mb-3">
            يغيّر ظهر البطاقة ولمسات السطح فقط؛ وجه البطاقة الورقية الرسمي (الكلمة/الشكل والإطار والشعار) لا يتغيّر أبداً.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {CARD_THEMES.map((t) => {
              const owned = isAdmin || t.id === 'classic' || ownedSkins.includes(t.skin);
              const active = settings.cardTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={themeBusy !== null}
                  onClick={() => handleSelectTheme(t)}
                  aria-pressed={active}
                  className={`theme-option ${active ? 'theme-option--active ' : ''}rounded-2xl border-2 p-2 text-center transition-all flex flex-col items-center gap-1.5 ${
                    active ? 'border-[#6d28d9] bg-white shadow-sm' : owned ? 'border-[#e9dff5] bg-white/70 hover:border-[#c4b5fd]' : 'border-dashed border-[#d8cfe6] bg-white/40'
                  }`}
                >
                  <div className="relative w-[72px]">
                    <CardBackView size="auto" themeOverride={t.id} label={`معاينة ثيم ${t.title}`} />
                    {!owned && (
                      <span className="absolute inset-0 rounded-xl bg-[#2b1b4f]/35 flex items-center justify-center">
                        <Lock size={18} className="text-white" />
                      </span>
                    )}
                    {active && (
                      <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#6d28d9] text-white flex items-center justify-center shadow">
                        <Check size={12} />
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-[#2b1b4f] flex items-center gap-1">
                    {themeBusy === t.id && <Spinner className="w-3 h-3" />}
                    {t.title}
                  </span>
                  <span className="text-[9px] font-bold text-[#857b98] leading-snug">
                    {owned ? (active ? 'مفعّل حالياً' : 'متاح — انقر للتفعيل') : `مقفل • ${t.priceHint}`}
                  </span>
                </button>
              );
            })}
          </div>
          {userProfile && (
            <div className="flex items-center justify-between gap-2 mt-3">
              <span className="text-[10px] font-bold text-[#857b98]">
                {CARD_THEMES.find((t) => t.id === settings.cardTheme)?.desc}
              </span>
              {onOpenShop && CARD_THEMES.some((t) => !(isAdmin || t.id === 'classic' || ownedSkins.includes(t.skin))) && (
                <button type="button" className="btn btn-soft btn-sm shrink-0" onClick={onOpenShop}>
                  متجر الثيمات
                </button>
              )}
            </div>
          )}
        </div>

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
          يحترم التطبيق أيضاً إعداد نظام التشغيل «تقليل الحركة» تلقائياً. تُحفظ الإعدادات المحلية في localStorage وتُستعاد عند إعادة الفتح، والثيم يُستعاد من حسابك.
        </p>
      </div>
    </Modal>
  );
};
