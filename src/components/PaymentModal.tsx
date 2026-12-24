/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Generic in-app payment sheet. It never names the payment provider, never
 * grants items locally, and only reports success after the server confirms
 * the order status (via signed webhook in production / simulated webhook in dev).
 */

import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, X, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Spinner, Alert } from './ui/Primitives';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  checkoutUrl: string;
  orderId: string;
  itemTitle: string;
  amount: number;
  currency: string;
  simulated: boolean;
  onConfirmed: (user: any) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  checkoutUrl,
  orderId,
  itemTitle,
  amount,
  currency,
  simulated,
  onConfirmed,
}) => {
  const [status, setStatus] = useState<'loading' | 'pending' | 'paid' | 'failed' | 'error'>('pending');
  const [error, setError] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setStatus('pending');
    setError(null);
    notifiedRef.current = false;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await apiRequest<{ success: boolean; status: string; user?: any }>(`/api/payments/check-status/${encodeURIComponent(orderId)}`);
        if (cancelled) return;
        if (res.status === 'paid') {
          setStatus('paid');
          if (!notifiedRef.current) {
            notifiedRef.current = true;
            if (res.user) onConfirmed(res.user);
          }
        } else if (res.status === 'failed' || res.status === 'reversed') {
          setStatus('failed');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setStatus('error');
          setError(err.message);
        }
      }
    };

    const interval = setInterval(poll, 1800);
    poll();
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, orderId, frameKey]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop !z-[85]" dir="rtl">
      <div className="modal-panel max-w-lg w-full h-[min(86dvh,700px)]">
        <div className="modal-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#2b1b4f] leading-snug">إتمام الدفع</h2>
              <p className="text-[11px] sm:text-xs font-bold text-[#6e6483] truncate">
                {itemTitle} • {amount} {currency === 'EGP' ? 'جنيه' : currency}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق"><X size={18} /></button>
        </div>

        {simulated && (
          <div className="px-4 py-2 bg-[#fffbeb] border-b border-[#fde68a] text-[11px] font-extrabold text-[#92400e] text-center">
            وضع تجريبي للتطوير: لن يتم خصم أي مبلغ حقيقي. تأكيد الدفع هنا يحاكي إشعار المزود.
          </div>
        )}

        <div className="relative flex-1 bg-[#faf7ff] overflow-hidden">
          {status === 'paid' && (
            <div className="absolute inset-0 z-20 bg-white/95 flex flex-col items-center justify-center text-center gap-3 p-6">
              <CheckCircle2 size={56} className="text-[#16a34a]" />
              <h3 className="font-display text-xl font-extrabold text-[#166534]">تم تأكيد الدفع!</h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed">أضاف الخادم مشترياتك إلى حسابك. يمكنك إغلاق النافذة ومتابعة اللعب.</p>
              <button type="button" className="btn btn-primary" onClick={onClose}>متابعة</button>
            </div>
          )}
          {status === 'failed' && (
            <div className="absolute inset-0 z-20 bg-white/95 flex flex-col items-center justify-center text-center gap-3 p-6">
              <XCircle size={56} className="text-[#dc2626]" />
              <h3 className="font-display text-xl font-extrabold text-[#991b1b]">لم تكتمل العملية</h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483]">أُلغيت العملية أو فشلت، ولم يُضف أي عنصر إلى حسابك.</p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-soft" onClick={onClose}>إغلاق</button>
                <button type="button" className="btn btn-primary" onClick={() => { setStatus('pending'); setFrameKey((k) => k + 1); }}>
                  <RefreshCw size={16} /> إعادة المحاولة
                </button>
              </div>
            </div>
          )}
          {status === 'error' && (
            <div className="absolute inset-0 z-20 bg-white/95 flex items-center justify-center p-6">
              <Alert type="error">{error || 'تعذر الاستعلام عن حالة الطلب.'}</Alert>
            </div>
          )}
          {status !== 'paid' && status !== 'failed' && status !== 'error' && (
            <>
              <iframe
                key={frameKey}
                src={checkoutUrl}
                title="بوابة الدفع"
                className="w-full h-full border-none"
              />
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-2 rounded-full bg-white/95 border border-[#e9dff5] px-3 py-1.5 text-[10px] font-bold text-[#6e6483] shadow-sm whitespace-nowrap">
                <Spinner className="w-3.5 h-3.5" /> بانتظار تأكيد الدفع من الخادم…
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
