/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../game/types';
import { soundManager } from '../utils/sound';
import { SecurePaymentModal } from './PaymobPaymentModal';

interface ShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onUpdateProfile,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | 'coins' | 'season_pass' | 'frames' | 'skins' | 'energy' | 'vip'>('all');
  const [checkoutData, setCheckoutData] = useState<{
    checkoutUrl: string;
    orderId: string;
    title: string;
    amount: number;
    currency: string;
    itemType: string;
    itemId: string;
  } | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  if (!isOpen) return null;

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedbackToast({ message, type });
    setTimeout(() => {
      setFeedbackToast((curr) => (curr?.message === message ? null : curr));
    }, 3000);
  };

  // Secure Payment Gateway Initiation (Kashier backend - zero branding on UI)
  const handleInitiatePayment = async (item: {
    title: string;
    amountEGP: number;
    itemType: 'coins' | 'subscription' | 'energy' | 'skin' | 'season_pass';
    itemId: string;
    grantCoins?: number;
  }) => {
    // Admin Master Bypass: automatically unlock everything without payment
    if (userProfile.isAdmin) {
      soundManager.playVictoryFanfare();
      handlePaymentSuccess('admin_instant_bypass', item.itemType, item.itemId);
      showToast(`تم تفعيل (${item.title}) مجاناً لحساب المشرف 👑`, 'success');
      return;
    }

    setIsProcessingPayment(true);
    soundManager.playCardSelect();
    try {
      const res = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: item.amountEGP,
          currency: 'EGP',
          itemType: item.itemType,
          itemId: item.itemId,
          itemTitle: item.title,
          userId: userProfile.id,
          userEmail: userProfile.email || `${userProfile.username}@el3ab-nahw.com`,
        }),
      });
      const data = await res.json();
      setIsProcessingPayment(false);

      if (data.success && data.checkoutUrl && data.orderId) {
        setCheckoutData({
          checkoutUrl: data.checkoutUrl,
          orderId: data.orderId,
          title: item.title,
          amount: item.amountEGP,
          currency: 'EGP',
          itemType: item.itemType,
          itemId: item.itemId,
        });
      } else {
        soundManager.playMatchError();
        showToast(data.error || 'تعذر بدء عملية الدفع الإلكتروني.', 'error');
      }
    } catch {
      setIsProcessingPayment(false);
      soundManager.playMatchError();
      showToast('حدث خطأ في الاتصال بالخادم.', 'error');
    }
  };

  // Successful Purchase Callback
  const handlePaymentSuccess = (orderId: string, itemType?: string, itemId?: string) => {
    setCheckoutData(null);
    soundManager.playVictoryFanfare();

    const boughtItemType = itemType || checkoutData?.itemType;
    const boughtItemId = itemId || checkoutData?.itemId;

    if (boughtItemType === 'coins') {
      const addedCoins = boughtItemId === 'coins_5000' ? 5000 : boughtItemId === 'coins_1500' ? 1500 : 500;
      onUpdateProfile({ coins: (userProfile.coins || 0) + addedCoins });
      showToast(`تم الدفع بنجاح! أضيف إلى رصيدك +${addedCoins.toLocaleString('ar-EG')} عملة ذهبية 🎉`, 'success');
    } else if (boughtItemType === 'season_pass' || boughtItemId === 'season_pass_pro') {
      onUpdateProfile({
        seasonPassPremium: true,
        isPremium: true,
        coins: (userProfile.coins || 0) + 500,
      });
      showToast('تم تفعيل بطاقة الموسم الممتازة (Season Pass) بنجاح وإضافة 500 عملة إضافية 🏆', 'success');
    } else if (boughtItemType === 'subscription') {
      onUpdateProfile({ isPremium: true, seasonPassPremium: true });
      showToast('تم تفعيل اشتراك المعلمين والـ VIP الممتاز بنجاح! شكراً لدعمك 👑', 'success');
    } else if (boughtItemType === 'energy') {
      onUpdateProfile({
        energy: {
          current: 5,
          max: 5,
          lastRechargeTime: Date.now(),
        },
      });
      showToast('تم شحن الطاقة الكاملة (5 مباريات) بنجاح ⚡', 'success');
    } else if (boughtItemType === 'skin' && boughtItemId) {
      const nextSkins = [...(userProfile.unlockedSkins || []), boughtItemId];
      onUpdateProfile({ unlockedSkins: nextSkins });
      showToast('تم شراء العنصر وتفعيله بنجاح ✨', 'success');
    }
  };

  // Buy with In-Game Coins
  const handleBuyWithCoins = (item: { id: string; name: string; coinPrice: number; type: 'skin' | 'frame' | 'energy' | 'season_pass' }) => {
    soundManager.playCardSelect();
    const currentCoins = userProfile.coins || 0;

    if (currentCoins < item.coinPrice) {
      soundManager.playMatchError();
      showToast(`رصيد العملات غير كافٍ! تحتاج إلى ${item.coinPrice - currentCoins} عملة إضافية.`, 'error');
      return;
    }

    const nextCoins = currentCoins - item.coinPrice;

    if (item.type === 'season_pass') {
      onUpdateProfile({
        coins: nextCoins,
        seasonPassPremium: true,
      });
      soundManager.playVictoryFanfare();
      showToast('تم فتح المسار الممتاز في مسار الموسم بنجاح 🏆', 'success');
      return;
    }

    if (item.type === 'energy') {
      onUpdateProfile({
        coins: nextCoins,
        energy: {
          current: 5,
          max: 5,
          lastRechargeTime: Date.now(),
        },
      });
      soundManager.playMatchSuccess();
      showToast('تم شحن طاقتك بالكامل (5/5) بنجاح ⚡', 'success');
      return;
    }

    if (item.type === 'frame') {
      const nextFrames = [...(userProfile.unlockedFrames || []), item.name];
      onUpdateProfile({
        coins: nextCoins,
        unlockedFrames: nextFrames,
        selectedFrame: item.name,
      });
      soundManager.playMatchSuccess();
      showToast(`تم شراء وتفعيل "${item.name}" بنجاح!`, 'success');
      return;
    }

    if (item.type === 'skin') {
      const nextSkins = [...(userProfile.unlockedSkins || []), item.id];
      onUpdateProfile({
        coins: nextCoins,
        unlockedSkins: nextSkins,
        selectedCardBack: item.id,
      });
      soundManager.playMatchSuccess();
      showToast(`تم شراء وتفعيل تصميم "${item.name}" بنجاح!`, 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-3xl bg-slate-900 border-2 border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 p-3.5 sm:p-4 text-slate-950 flex items-center justify-between border-b border-amber-400/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl sm:text-3xl">🛍️</span>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-950 leading-tight">متجر العب نحو (Shop)</h3>
              <p className="text-[11px] font-bold text-slate-900 leading-tight">باقات العملات، بطاقة الموسم، إطارات الأفاتار، واشتراك المعلمين</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Coin Balance Pill */}
            <div className="bg-slate-950/80 px-2.5 py-1 rounded-full border border-yellow-300 text-amber-300 font-mono font-black text-xs flex items-center gap-1 shadow">
              <span>🪙</span>
              <span>{(userProfile.coins || 0).toLocaleString('ar-EG')}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-slate-950/30 hover:bg-slate-950/50 text-slate-950 font-black flex items-center justify-center text-xs cursor-pointer transition-all"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Feedback Alert Toast */}
        <AnimatePresence>
          {feedbackToast && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={`p-2 text-center text-xs font-bold shrink-0 ${
                feedbackToast.type === 'success'
                  ? 'bg-emerald-950 text-emerald-200 border-b border-emerald-500/40'
                  : 'bg-red-950 text-red-200 border-b border-red-500/40'
              }`}
            >
              {feedbackToast.message}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 p-2 bg-slate-950/60 border-b border-slate-800 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'all' as const, label: 'الكل', icon: '🌟' },
            { id: 'coins' as const, label: 'باقات العملات', icon: '🪙' },
            { id: 'season_pass' as const, label: 'بطاقة الموسم', icon: '🏆' },
            { id: 'vip' as const, label: 'اشتراك المعلمين وVIP', icon: '👑' },
            { id: 'energy' as const, label: 'شحن الطاقة', icon: '⚡' },
            { id: 'frames' as const, label: 'إطارات الأفاتار', icon: '🖼️' },
            { id: 'skins' as const, label: 'تصميمات الكروت', icon: '🃏' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1 cursor-pointer ${
                activeCategory === cat.id
                  ? 'bg-amber-500 text-slate-950 font-black shadow'
                  : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* Shop Items Grid */}
        <div className="p-3 sm:p-5 overflow-y-auto space-y-5 flex-1">
          {/* SECTION 1: COIN PACKS */}
          {(activeCategory === 'all' || activeCategory === 'coins') && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-1.5">
                  <span>🪙</span>
                  <span>باقات العملات الذهبية (إتمام الدفع الآمن):</span>
                </h4>
                <span className="text-[10px] text-slate-400">بطاقات بنكية • ميزة • محافظ إلكترونية</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'coins_500',
                    title: 'حزمة البداية (500 عملة)',
                    coins: 500,
                    amountEGP: 20,
                    icon: '🪙',
                    tag: 'الأكثر توفيراً',
                  },
                  {
                    id: 'coins_1500',
                    title: 'حزمة الفارس (1,500 عملة)',
                    coins: 1500,
                    amountEGP: 50,
                    icon: '💰',
                    tag: 'الأكثر شعبية 🔥',
                    featured: true,
                  },
                  {
                    id: 'coins_5000',
                    title: 'كنز النحاة (5,000 عملة)',
                    coins: 5000,
                    amountEGP: 120,
                    icon: '👑',
                    tag: 'أفضل قيمة 💎',
                  },
                ].map((pack) => (
                  <div
                    key={pack.id}
                    className={`p-3 rounded-2xl border-2 flex flex-col justify-between text-center relative transition-all ${
                      pack.featured
                        ? 'bg-gradient-to-b from-amber-950/60 via-slate-800 to-slate-900 border-amber-400 shadow-xl'
                        : 'bg-slate-800/80 border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    {pack.tag && (
                      <span className="absolute -top-2.5 inset-x-0 mx-auto w-fit bg-amber-400 text-slate-950 text-[9px] font-black px-2 py-0.5 rounded-full shadow border border-amber-300">
                        {pack.tag}
                      </span>
                    )}

                    <div className="pt-1">
                      <span className="text-3xl block mb-1">{pack.icon}</span>
                      <h5 className="font-black text-xs text-white">{pack.title}</h5>
                      <span className="text-lg font-black text-amber-400 font-mono block mt-0.5">
                        +{pack.coins.toLocaleString('ar-EG')}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isProcessingPayment}
                      onClick={() =>
                        handleInitiatePayment({
                          title: pack.title,
                          amountEGP: pack.amountEGP,
                          itemType: 'coins',
                          itemId: pack.id,
                          grantCoins: pack.coins,
                        })
                      }
                      className="mt-2.5 w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 text-slate-950 font-black text-xs shadow cursor-pointer transition-all flex items-center justify-center gap-1.5"
                    >
                      <span>💳</span>
                      <span>شراء الآن ({pack.amountEGP} ج.م)</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 2: SEASON PASS (بطاقة الموسم) */}
          {(activeCategory === 'all' || activeCategory === 'season_pass') && (
            <div className="space-y-2.5">
              <h4 className="text-xs sm:text-sm font-black text-amber-400 flex items-center gap-1.5">
                <span>🏆</span>
                <span>بطاقة الموسم الممتازة (Season Pass Pro):</span>
              </h4>

              <div className="bg-gradient-to-br from-amber-950/60 via-purple-950/70 to-slate-900 p-4 rounded-3xl border-2 border-amber-500/50 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                <div className="space-y-1.5 text-center sm:text-right">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="text-2xl">🏆</span>
                    <h5 className="text-base font-black text-white">بطاقة الموسم: فرسان النحو 1</h5>
                    {userProfile.seasonPassPremium ? (
                      <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                        مفعّلة لديك ✓
                      </span>
                    ) : (
                      <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full">
                        حصرية
                      </span>
                    )}
                  </div>
                  <ul className="text-xs text-slate-300 space-y-0.5">
                    <li>✓ فتح كافة جوائز المسار الممتاز في مراحل الموسم الـ 7.</li>
                    <li>✓ 500 عملة ذهبية إضافية فورية عند التفعيل.</li>
                    <li>✓ خلفية كروت الفينيق الناري وإطار سيبويه الأسطوري.</li>
                  </ul>
                </div>

                <div className="text-center shrink-0">
                  <div className="text-xl font-black text-amber-300 font-mono mb-1.5">75 ج.م</div>
                  {userProfile.seasonPassPremium ? (
                    <button
                      type="button"
                      disabled
                      className="px-5 py-2 rounded-xl bg-emerald-600/50 text-white font-black text-xs border border-emerald-400"
                    >
                      البطاقة مفعّلة ✓
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isProcessingPayment}
                      onClick={() =>
                        handleInitiatePayment({
                          title: 'بطاقة الموسم الممتازة - Season Pass Pro',
                          amountEGP: 75,
                          itemType: 'season_pass',
                          itemId: 'season_pass_pro',
                        })
                      }
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 text-slate-950 font-black text-xs shadow-lg cursor-pointer transition-all"
                    >
                      إتمام الشراء الآن 💳
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: TEACHER DASHBOARD & VIP SUBSCRIPTION */}
          {(activeCategory === 'all' || activeCategory === 'vip') && (
            <div className="space-y-2.5">
              <h4 className="text-xs sm:text-sm font-black text-purple-300 flex items-center gap-1.5">
                <span>👑</span>
                <span>اشتراك المعلمين والـ VIP (Teacher & VIP Pro Pass):</span>
              </h4>

              <div className="bg-gradient-to-br from-purple-950/80 via-slate-800 to-indigo-950/90 p-4 rounded-3xl border-2 border-purple-500/50 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                <div className="space-y-1.5 text-center sm:text-right">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="text-2xl">🧑‍🏫</span>
                    <h5 className="text-base font-black text-white">اشتراك المعلم المحترف (Teacher VIP Pass)</h5>
                    {userProfile.isPremium ? (
                      <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                        مفعّل لديك ✓
                      </span>
                    ) : (
                      <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] px-2 py-0.5 rounded-full font-bold">
                        اشتراك شهري
                      </span>
                    )}
                  </div>

                  <ul className="text-xs text-slate-300 space-y-0.5">
                    <li>✓ فتح لوحة تحكم المعلم (Teacher Dashboard) وإحصائيات الطلاب.</li>
                    <li>✓ إنشاء غرف وفصول خاصة غير محدودة وبدون قيود المستوى.</li>
                    <li>✓ فتح المسار الممتاز في مسار الموسم مجاناً (Season Pass Premium).</li>
                    <li>✓ إطار الأفاتار الملكي الذهبي للمعلمين وشعار VIP.</li>
                  </ul>
                </div>

                <div className="text-center shrink-0">
                  <div className="text-xl font-black text-amber-300 font-mono mb-1.5">149 ج.م / شهر</div>
                  {userProfile.isPremium ? (
                    <button
                      type="button"
                      disabled
                      className="px-5 py-2 rounded-xl bg-emerald-600/50 text-white font-black text-xs border border-emerald-400"
                    >
                      الاشتراك نشط ومفعّل ✓
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isProcessingPayment}
                      onClick={() =>
                        handleInitiatePayment({
                          title: 'اشتراك المعلمين وVIP - العب نحو',
                          amountEGP: 149,
                          itemType: 'subscription',
                          itemId: 'teacher_vip_monthly',
                        })
                      }
                      className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 text-white font-black text-xs shadow-xl shadow-purple-500/30 cursor-pointer transition-all"
                    >
                      إتمام الدفع الآمن 💳
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: ENERGY REFILLS */}
          {(activeCategory === 'all' || activeCategory === 'energy') && (
            <div className="space-y-2.5">
              <h4 className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-1.5">
                <span>⚡</span>
                <span>شحن طاقة المباريات (Energy Refill):</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">⚡</span>
                    <div>
                      <h5 className="font-black text-white text-xs">شحن الطاقة الكاملة (5 مباريات)</h5>
                      <span className="text-[11px] text-amber-300 font-bold">150 عملة ذهبية</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBuyWithCoins({ id: 'energy_full', name: 'شحن الطاقة الكاملة', coinPrice: 150, type: 'energy' })}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shadow transition-all"
                  >
                    شحن (150 🪙)
                  </button>
                </div>

                <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">💳</span>
                    <div>
                      <h5 className="font-black text-white text-xs">شحن الطاقة المباشر</h5>
                      <span className="text-[11px] text-emerald-400 font-bold">15 ج.م فقط</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleInitiatePayment({
                        title: 'شحن الطاقة الكاملة (5 مباريات)',
                        amountEGP: 15,
                        itemType: 'energy',
                        itemId: 'energy_full_egp',
                      })
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer shadow transition-all"
                  >
                    شراء الآن (15 ج.م)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: AVATAR FRAMES */}
          {(activeCategory === 'all' || activeCategory === 'frames') && (
            <div className="space-y-2.5">
              <h4 className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-1.5">
                <span>🖼️</span>
                <span>إطارات الأفاتار الحصرية:</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'frame_crown', name: 'إطار التاج الملكي 👑', coinPrice: 400, icon: '👑', color: '#EAB308' },
                  { id: 'frame_scholar', name: 'إطار البلاغة المضيء 📜', coinPrice: 600, icon: '📜', color: '#06B6D4' },
                  { id: 'frame_sibawayh', name: 'إطار سيبويه الخارق 🌟', coinPrice: 1000, icon: '🌟', color: '#8B5CF6' },
                ].map((frame) => {
                  const isOwned = (userProfile.unlockedFrames || []).includes(frame.name);
                  const isEquipped = userProfile.selectedFrame === frame.name;

                  return (
                    <div
                      key={frame.id}
                      className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700 flex flex-col justify-between text-center items-center"
                    >
                      <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl border-4 mb-1.5 shadow" style={{ borderColor: frame.color }}>
                        {userProfile.avatar || '🦁'}
                      </div>
                      <h5 className="font-black text-white text-xs">{frame.name}</h5>

                      {isOwned ? (
                        <button
                          type="button"
                          onClick={() => onUpdateProfile({ selectedFrame: frame.name })}
                          className={`mt-2 w-full py-1.5 rounded-xl font-bold text-xs ${
                            isEquipped
                              ? 'bg-purple-900/60 text-purple-300 border border-purple-400/40'
                              : 'bg-slate-700 hover:bg-slate-600 text-white cursor-pointer'
                          }`}
                        >
                          {isEquipped ? 'مفعّل حالياً ✓' : 'تعيين الإطار'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuyWithCoins({ id: frame.id, name: frame.name, coinPrice: frame.coinPrice, type: 'frame' })}
                          className="mt-2 w-full py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shadow transition-all"
                        >
                          شراء ({frame.coinPrice} 🪙)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 6: CARD SKINS */}
          {(activeCategory === 'all' || activeCategory === 'skins') && (
            <div className="space-y-2.5">
              <h4 className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-1.5">
                <span>🃏</span>
                <span>تصميمات وخلفيات الكروت:</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'skin_cosmic', name: 'خلفية المجرة الذهبية', coinPrice: 300, icon: '🌌', bg: 'from-amber-600 to-yellow-800' },
                  { id: 'skin_emerald', name: 'خلفية الزمرد الملكي', coinPrice: 500, icon: '💎', bg: 'from-emerald-700 to-teal-900' },
                  { id: 'skin_phoenix', name: 'خلفية الفينيق الناري', coinPrice: 800, icon: '🔥', bg: 'from-red-600 to-orange-800' },
                ].map((skin) => {
                  const isOwned = (userProfile.unlockedSkins || []).includes(skin.id);
                  const isEquipped = userProfile.selectedCardBack === skin.id;

                  return (
                    <div
                      key={skin.id}
                      className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700 flex flex-col justify-between text-center items-center"
                    >
                      <div className={`w-14 h-18 rounded-xl bg-gradient-to-tr ${skin.bg} flex items-center justify-center text-2xl shadow-lg border-2 border-white/30 mb-1.5`}>
                        {skin.icon}
                      </div>
                      <h5 className="font-black text-white text-xs">{skin.name}</h5>

                      {isOwned ? (
                        <button
                          type="button"
                          onClick={() => onUpdateProfile({ selectedCardBack: skin.id })}
                          className={`mt-2 w-full py-1.5 rounded-xl font-bold text-xs ${
                            isEquipped
                              ? 'bg-purple-900/60 text-purple-300 border border-purple-400/40'
                              : 'bg-slate-700 hover:bg-slate-600 text-white cursor-pointer'
                          }`}
                        >
                          {isEquipped ? 'مفعّل حالياً ✓' : 'تفعيل التصميم'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuyWithCoins({ id: skin.id, name: skin.name, coinPrice: skin.coinPrice, type: 'skin' })}
                          className="mt-2 w-full py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shadow transition-all"
                        >
                          شراء ({skin.coinPrice} 🪙)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Generic Secure Payment Modal */}
      {checkoutData && (
        <SecurePaymentModal
          isOpen={!!checkoutData}
          onClose={() => setCheckoutData(null)}
          checkoutUrl={checkoutData.checkoutUrl}
          orderId={checkoutData.orderId}
          itemTitle={checkoutData.title}
          amount={checkoutData.amount}
          currency={checkoutData.currency}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
};
