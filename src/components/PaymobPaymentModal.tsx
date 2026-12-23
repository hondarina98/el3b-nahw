/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { soundManager } from '../utils/sound';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  checkoutUrl: string;
  orderId: string;
  itemTitle: string;
  amount: number;
  currency?: string;
  onPaymentSuccess: (orderId: string, itemType?: string, itemId?: string) => void;
}

export const PaymobPaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  checkoutUrl,
  orderId,
  itemTitle,
  amount,
  currency = 'EGP',
  onPaymentSuccess,
}) => {
  const [loading, setLoading] = useState(true);
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Monitor iframe navigation & backend status polling
  useEffect(() => {
    if (!isOpen || !orderId) return;

    let pollInterval: NodeJS.Timeout;
    setLoading(true);
    setPaymentCompleted(false);

    // Poll payment status every 2 seconds
    pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/payment/check-status/${orderId}`);
        const data = await res.json();
        if (data.status === 'success' && !paymentCompleted) {
          setPaymentCompleted(true);
          clearInterval(pollInterval);
          soundManager.playVictoryFanfare();
          onPaymentSuccess(orderId, data.itemType, data.itemId);
        }
      } catch {
        // Ignore polling errors
      }
    }, 2000);

    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [isOpen, orderId, paymentCompleted, onPaymentSuccess]);

  // Handle postMessage or navigation from iframe
  const handleIframeLoad = () => {
    setLoading(false);
    try {
      const iframeHref = iframeRef.current?.contentWindow?.location.href;
      if (iframeHref && iframeHref.includes('payment-success')) {
        soundManager.playVictoryFanfare();
        onPaymentSuccess(orderId);
      }
    } catch {
      // Cross-origin restriction is normal for 3rd party iframes
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/90 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-lg bg-slate-900 border-2 border-emerald-500/60 rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[90dvh] max-h-[720px]"
      >
        {/* Header (Clean & Generic - Zero third-party branding) */}
        <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 p-4 border-b border-emerald-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-600/30 border border-emerald-400 flex items-center justify-center text-lg shadow">
              🛡️
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-white">بوابة الدفع الإلكتروني الآمن</span>
                <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded-full font-bold">
                  تشفير 256-bit
                </span>
              </div>
              <span className="text-[11px] text-slate-400 block font-mono">
                {itemTitle} • {amount} {currency}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-bold text-sm cursor-pointer transition-all border border-slate-700"
            title="إغلاق نافذة الدفع"
          >
            ✕
          </button>
        </div>

        {/* Webview Container / Simulated In-App Iframe */}
        <div className="relative flex-1 w-full bg-slate-950 overflow-hidden">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 z-20 gap-3">
              <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin" />
              <span className="text-xs text-emerald-200 font-bold">جاري فتح نافذة الدفع الآمنة...</span>
            </div>
          )}

          <iframe
            ref={iframeRef}
            src={checkoutUrl}
            onLoad={handleIframeLoad}
            title="Secure Payment Gateway"
            className="w-full h-full border-none"
          />
        </div>

        {/* Footer info bar */}
        <div className="bg-slate-950/80 p-2.5 px-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
          <span>يتم تأكيد العملية وإضافة المشتريات تلقائياً عبر اتصال بنكي مشفّر</span>
          <button
            type="button"
            onClick={onClose}
            className="text-emerald-400 hover:text-white underline font-bold cursor-pointer"
          >
            إلغاء المعاملة
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const SecurePaymentModal = PaymobPaymentModal;
