/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rewarded ads stay disabled until a trusted provider verification secret is
 * configured on the server. We never show a fake countdown or grant local
 * rewards without provider proof.
 */

import React from 'react';
import { Modal, Alert } from './ui/Primitives';
import { Zap, ShieldCheck } from 'lucide-react';

export type RewardType = 'double_xp' | 'energy' | 'coins';

interface RewardedAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  rewardType: RewardType;
  onRewardGranted?: (rewardType: RewardType) => void;
  customAdUnitId?: string;
}

export const RewardedAdModal: React.FC<RewardedAdModalProps> = ({ isOpen, onClose, rewardType }) => {
  const label = rewardType === 'energy' ? 'شحن الطاقة' : rewardType === 'coins' ? 'مكافأة العملات' : 'مضاعفة الخبرة';
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="مكافآت الإعلانات"
      subtitle={`نوع المكافأة المطلوب: ${label}`}
      icon={<Zap size={22} />}
      size="sm"
    >
      <div className="space-y-4">
        <Alert type="info">
          مكافآت الإعلانات <strong>غير مفعّلة حالياً</strong> لأن مزود الإعلانات الموثوق لم يُربط بعد بالخادم. لن نمنح أي مكافأة دون إثبات مشاهدة حقيقي من المزود.
        </Alert>
        <div className="rounded-2xl border-2 border-[#a7e8e5] bg-[#ecfdfa] p-4 text-xs sm:text-sm font-bold text-[#0b6b6b] leading-relaxed space-y-1.5">
          <div className="font-extrabold flex items-center gap-1.5"><Zap size={16} /> كيف تتجدد الطاقة؟</div>
          <p>طاقتك 5 نقاط، وكل مباراة (غير التدريب الموجّه) تستهلك نقطة واحدة.</p>
          <p>تتجدد نقطة تلقائياً كل 15 دقيقة حتى تصل إلى 5/5 — دون الحاجة لأي إعلان.</p>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#857b98] justify-center">
          <ShieldCheck size={13} /> عند ربط مزود الإعلانات سيُتحقق من الإثبات على الخادم قبل منح أي مكافأة.
        </div>
        <button type="button" className="btn btn-primary w-full" onClick={onClose}>فهمت</button>
      </div>
    </Modal>
  );
};
