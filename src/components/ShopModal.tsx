/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ShoppingBag, Coins, Zap, Crown, GraduationCap, Image as ImageIcon, Check, RefreshCw } from 'lucide-react';
import { UserProfile } from '../game/types';
import { ShopItem } from '../game/data';
import { apiRequest, ApiError } from '../api/client';
import { Modal, Alert, Spinner, EmptyState, Tabs } from './ui/Primitives';
import { PaymentModal } from './PaymentModal';
import { soundManager } from '../utils/sound';
import { formatArabicNumber } from '../game/helpers';

interface ShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  inline?: boolean;
}

const CATEGORY_LABEL: Record<string, string> = {
  all: 'الكل',
  coins: 'العملات',
  energy: 'الطاقة',
  season_pass: 'بطاقة الموسم',
  vip: 'اشتراك المعلمين',
  skins: 'خلفيات الكروت',
  frames: 'الإطارات',
};

const CATEGORY_ICON: Record<string, React.ReactNode> = {
  coins: <Coins size={16} />,
  energy: <Zap size={16} />,
  season_pass: <Crown size={16} />,
  vip: <GraduationCap size={16} />,
  skins: <ImageIcon size={16} />,
  frames: <ImageIcon size={16} />,
};

export const ShopModal: React.FC<ShopModalProps> = ({ isOpen, onClose, userProfile, onUserUpdated, inline = false }) => {
  const [items, setItems] = useState<ShopItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<'test' | 'live' | 'unavailable'>('unavailable');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('all');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [checkout, setCheckout] = useState<{
    checkoutUrl: string;
    orderId: string;
    itemTitle: string;
    amount: number;
    currency: string;
    simulated: boolean;
  } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3600);
  };

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; items: ShopItem[]; paymentMode: 'test' | 'live' | 'unavailable' }>('/api/shop/catalog', { auth: false });
      setItems(res.items || []);
      setPaymentMode(res.paymentMode || 'unavailable');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل المتجر.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setTab('all');
      setToast(null);
      setCheckout(null);
      loadCatalog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const categories = ['all', ...Array.from(new Set(items.map((i) => i.category)))];
  const visibleItems = items.filter((i) => tab === 'all' || i.category === tab);
  const currentCoins = userProfile.coins || 0;

  const handleBuyWithCoins = async (item: ShopItem) => {
    setBusyItemId(item.id);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; message: string; user: UserProfile }>('/api/shop/buy-with-coins', {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id }),
      });
      onUserUpdated(res.user);
      soundManager.playMatchSuccess();
      showToast(res.message || 'تم الشراء بنجاح.');
    } catch (err) {
      soundManager.playMatchError();
      showToast(err instanceof ApiError ? err.message : 'تعذر إتمام الشراء.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  const handlePaidCheckout = async (item: ShopItem) => {
    setBusyItemId(item.id);
    setError(null);
    try {
      const res = await apiRequest<{
        success: boolean;
        orderId: string;
        checkoutUrl: string;
        amount: number;
        currency: string;
        simulated: boolean;
        itemTitle: string;
      }>('/api/payments/checkout', {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id }),
      });
      setCheckout({
        checkoutUrl: res.checkoutUrl,
        orderId: res.orderId,
        itemTitle: res.itemTitle || item.title,
        amount: res.amount,
        currency: res.currency,
        simulated: res.simulated,
      });
    } catch (err) {
      soundManager.playMatchError();
      showToast(err instanceof ApiError ? err.message : 'تعذر بدء عملية الدفع.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen && !checkout}
        onClose={onClose}
        title="متجر العب نحو"
        subtitle="الأسعار والعناصر تأتي من الخادم، ولا تُضاف أي مكافأة قبل تأكيد الدفع."
        icon={<ShoppingBag size={22} />}
        size="xl"
        inline={inline}
        closable={!inline}
        closeOnBackdrop={!inline}
      >
        <div className="space-y-4">
          {error && (
            <Alert type="error">
              <div className="flex items-center justify-between gap-3">
                <span>{error}</span>
                <button type="button" className="btn btn-soft btn-sm" onClick={loadCatalog}><RefreshCw size={13} /> تحديث</button>
              </div>
            </Alert>
          )}
          {toast && <Alert type={toast.type}>{toast.text}</Alert>}
          {paymentMode === 'test' && (
            <Alert type="warning">
              الدفع الإلكتروني يعمل حالياً في <strong>الوضع التجريبي</strong> (لا يتم خصم أموال حقيقية). في الإنتاج يلزم ربط مفاتيح مزود الدفع وتوقيع الـ Webhook.
            </Alert>
          )}
          {paymentMode === 'unavailable' && (
            <Alert type="info">الدفع الإلكتروني غير مفعّل في هذه النسخة. يمكنك الشراء بالعملات الذهبية التي تجمعها من المباريات والمكافآت.</Alert>
          )}

          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#fde68a] bg-[#fffbeb] px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#92400e]">
              <Coins size={18} /> رصيدك الحالي
            </div>
            <div className="text-lg font-black text-[#92400e]">{formatArabicNumber(currentCoins)} عملة</div>
          </div>

          <Tabs
            tabs={categories.map((c) => ({ id: c, label: CATEGORY_LABEL[c] || c, icon: CATEGORY_ICON[c] }))}
            active={tab}
            onChange={setTab}
          />

          {loading && items.length === 0 ? (
            <div className="py-10 flex justify-center"><Spinner className="w-7 h-7" /></div>
          ) : visibleItems.length === 0 && !error ? (
            <EmptyState icon="🛍️" title="لا توجد عناصر في هذا القسم" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleItems.map((item) => {
                const owned = !!(
                  (item.id === 'season_pass' && userProfile.seasonPassPremium) ||
                  (item.id === 'vip_teacher' && userProfile.isPremium) ||
                  (item.grants?.skin && (userProfile.unlockedSkins || []).includes(String(item.grants.skin))) ||
                  (item.grants?.frame && (userProfile.unlockedFrames || []).includes(String(item.grants.frame)))
                );
                const affordable = !item.coinOnly || currentCoins >= (item.coinPrice || 0);
                const isBusy = busyItemId === item.id;
                return (
                  <div key={item.id} className={`rounded-3xl border-2 p-4 flex flex-col gap-2.5 ${owned ? 'border-[#bbf7d0] bg-[#f0fdf4]' : 'border-[#eee5f8] bg-white'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="w-12 h-12 rounded-2xl bg-[#f5f0fb] border border-[#e9dff5] flex items-center justify-center text-2xl shrink-0">{item.icon}</span>
                      {owned ? (
                        <span className="chip bg-[#dcfce7] text-[#166534] border border-[#bbf7d0]"><Check size={12} /> مملوك</span>
                      ) : item.badge ? (
                        <span className="chip bg-[#fef3c7] text-[#92400e] border border-[#fde68a]">{item.badge}</span>
                      ) : null}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-extrabold text-[#2b1b4f] text-sm sm:text-base leading-snug">{item.title}</h3>
                      <p className="text-[11px] sm:text-xs font-semibold text-[#6e6483] leading-relaxed mt-1">{item.description}</p>
                    </div>
                    {item.coinOnly ? (
                      <button
                        type="button"
                        className={`btn btn-sm w-full ${affordable && !owned ? 'btn-gold' : 'btn-soft opacity-70'}`}
                        disabled={isBusy || owned || !affordable}
                        onClick={() => handleBuyWithCoins(item)}
                      >
                        {isBusy ? <Spinner className="w-4 h-4" /> : owned ? 'تم الشراء' : affordable ? <>شراء بـ {formatArabicNumber(item.coinPrice || 0)} عملة</> : 'رصيد غير كافٍ'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`btn btn-sm w-full ${paymentMode !== 'unavailable' && !owned ? 'btn-primary' : 'btn-soft opacity-70'}`}
                        disabled={isBusy || owned || paymentMode === 'unavailable'}
                        onClick={() => handlePaidCheckout(item)}
                      >
                        {isBusy ? <Spinner className="w-4 h-4 !text-white" /> : owned ? 'مفعّل في حسابك' : paymentMode === 'unavailable' ? 'الدفع غير متاح' : `شراء الآن • ${item.priceEGP} جنيه`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-[10px] font-bold text-[#857b98] text-center leading-relaxed">
            لا نخزّن بيانات بطاقات الدفع على خوادمنا؛ تتم العملية عبر بوابة الدفع ثم يؤكدها الخادم بإشعار موقّع.
          </p>
        </div>
      </Modal>

      {checkout && (
        <PaymentModal
          isOpen={!!checkout}
          onClose={() => setCheckout(null)}
          checkoutUrl={checkout.checkoutUrl}
          orderId={checkout.orderId}
          itemTitle={checkout.itemTitle}
          amount={checkout.amount}
          currency={checkout.currency}
          simulated={checkout.simulated}
          onConfirmed={(user) => {
            onUserUpdated(user);
            soundManager.playVictoryFanfare();
            showToast('تم تأكيد الدفع وإضافة المشتريات إلى حسابك.');
          }}
        />
      )}
    </>
  );
};
