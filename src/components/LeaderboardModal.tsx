/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Trophy, RefreshCw, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../game/types';
import { apiRequest, ApiError } from '../api/client';
import { Modal, Alert, EmptyState, Spinner } from './ui/Primitives';
import { formatArabicNumber } from '../game/helpers';
import { CharacterAvatar } from './CharacterAvatar';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
}

interface LeaderRow {
  rank: number;
  displayName: string;
  avatar: string;
  level: number;
  xp: number;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ isOpen, onClose, userProfile }) => {
  const [players, setPlayers] = useState<LeaderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ success: boolean; players: LeaderRow[] }>('/api/leaderboard', { auth: false });
      setPlayers(res.players || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل لوحة الصدارة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const myName = userProfile.name || userProfile.username;
  const myRow: LeaderRow = {
    rank: 0,
    displayName: myName,
    avatar: userProfile.avatar,
    level: userProfile.level,
    xp: userProfile.xp,
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="لوحة الصدارة"
      subtitle="ترتيب اللاعبين الحقيقيين حسب نقاط الخبرة — نعرض أسماء العرض فقط دون أي بريد إلكتروني."
      icon={<Trophy size={22} className="text-[#d9970f]" />}
      size="md"
    >
      <div className="space-y-3">
        {error && (
          <Alert type="error">
            <div className="flex items-center justify-between gap-3">
              <span>{error}</span>
              <button type="button" className="btn btn-soft btn-sm" onClick={load}>إعادة المحاولة</button>
            </div>
          </Alert>
        )}

        {/* Current player summary */}
        <div className="rounded-2xl border-2 border-[#ddd6fe] bg-[#f5f0ff] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white border border-[#c4b5fd] flex items-center justify-center text-2xl overflow-hidden shrink-0">
              <CharacterAvatar avatar={userProfile.avatar} customAvatarUrl={userProfile.customAvatarUrl} name={myName} className="w-full h-full" imgClassName="w-[92%] h-[92%] object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#2b1b4f] truncate">{myName} <span className="text-[10px] bg-[#6d28d9] text-white rounded-md px-1.5 py-0.5 mr-1">أنت</span></div>
              <div className="text-[11px] font-bold text-[#6e6483]">المستوى {userProfile.level}</div>
            </div>
          </div>
          <div className="text-left shrink-0">
            <div className="text-sm font-black text-[#6d28d9]">{formatArabicNumber(userProfile.xp)} XP</div>
          </div>
        </div>

        {loading && players.length === 0 ? (
          <div className="py-10 flex justify-center"><Spinner className="w-7 h-7" /></div>
        ) : players.length === 0 && !error ? (
          <EmptyState icon="🏅" title="لا يوجد لاعبون بعد" description="كن أول من يحقق نقاط خبرة ليظهر اسمه في لوحة الصدارة." />
        ) : (
          <div className="space-y-1.5">
            {players.map((p) => {
              const isMe = p.displayName === myName && p.xp === userProfile.xp;
              const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : `#${p.rank}`;
              return (
                <div
                  key={`${p.rank}_${p.displayName}`}
                  className={`rounded-2xl border-2 p-2.5 flex items-center justify-between gap-2 ${
                    isMe ? 'border-[#6d28d9] bg-[#f5f0ff]' : p.rank <= 3 ? 'border-[#fde68a] bg-[#fffbeb]' : 'border-[#eee5f8] bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 text-center font-black text-sm text-[#b45309] shrink-0">{medal}</span>
                    <span className="w-10 h-10 rounded-2xl bg-[#f5f0fb] border border-[#e9dff5] flex items-center justify-center text-xl shrink-0">{p.avatar}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#2b1b4f] truncate">{p.displayName} {isMe && <span className="text-[10px] text-[#6d28d9]">(أنت)</span>}</div>
                      <div className="text-[11px] font-bold text-[#857b98]">المستوى {p.level}</div>
                    </div>
                  </div>
                  <div className="text-sm font-black text-[#4c1d95] shrink-0">{formatArabicNumber(p.xp)} XP</div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[10px] font-bold text-[#857b98] inline-flex items-center gap-1"><ShieldCheck size={12} /> تُحدَّث النقاط على الخادم بعد كل مباراة.</span>
          <button type="button" className="btn btn-soft btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> تحديث
          </button>
        </div>
      </div>
    </Modal>
  );
};
