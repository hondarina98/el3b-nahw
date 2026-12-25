/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { Trophy, BookOpen, RotateCcw, Home, Coins, Zap, Clock, Target, Star } from 'lucide-react';
import { Player, MatchMistake, GameMatchSummary, MatchRewardSummary } from '../game/types';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';
import { Tabs } from './ui/Primitives';
import { formatArabicNumber } from '../game/helpers';
import { CharacterAvatar } from './CharacterAvatar';

interface VictoryModalProps {
  isOpen: boolean;
  player: Player;
  opponent: Player;
  earnedXP: number;
  mistakes: MatchMistake[];
  summary?: GameMatchSummary;
  rewards?: MatchRewardSummary | null;
  onPlayAgain: () => void;
  onGoHome: () => void;
  onOpenMistakes: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  isOpen,
  player,
  opponent,
  earnedXP,
  mistakes,
  summary,
  rewards,
  onPlayAgain,
  onGoHome,
  onOpenMistakes,
}) => {
  const outcome: 'me' | 'opponent' | 'draw' =
    rewards?.isDraw || rewards?.winner === 'draw'
      ? 'draw'
      : rewards?.winner === 'me' || rewards?.won === true
      ? 'me'
      : rewards?.winner === 'opponent' || rewards?.won === false
      ? 'opponent'
      : player.score > opponent.score
      ? 'me'
      : player.score < opponent.score
      ? 'opponent'
      : 'draw';

  const isWinner = outcome === 'me';
  const isDraw = outcome === 'draw';
  const [tab, setTab] = useState<'overview' | 'summary'>('overview');

  useEffect(() => {
    if (!isOpen) return;
    setTab('overview');
    if (isWinner) {
      soundManager.playVictoryFanfare();
      triggerHaptic('success');
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.55 },
          colors: ['#6d28d9', '#d9368f', '#0ea5a5', '#f5b324', '#84cc16'],
        });
      }
    } else if (isDraw) {
      soundManager.playCardSelect();
      triggerHaptic('light');
    } else {
      soundManager.playMatchError();
      triggerHaptic('error');
    }
  }, [isOpen, isWinner, isDraw]);

  if (!isOpen) return null;

  const correct = summary?.correctCount ?? player.capturedWords.length;
  const wrong = summary?.wrongCount ?? mistakes.length;
  const accuracy =
    summary?.accuracyRate ??
    (correct + wrong > 0 ? Math.round((correct / (correct + wrong)) * 100) : 100);
  const duration = summary?.matchDurationSeconds ?? 0;
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  const timeFormatted = `${minutes}:${String(seconds).padStart(2, '0')}`;
  const coinsEarned = rewards?.coinsEarned ?? summary?.coinsEarned ?? 0;
  const xpEarned = rewards?.earnedXP ?? earnedXP;
  const jokers = Math.max(0, player.score - player.capturedWords.length);

  return (
    <div className="modal-backdrop !z-[75]" dir="rtl">
      <motion.div
        initial={{ opacity: 0, y: 22, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="modal-panel max-w-md w-full"
      >
        {/* Header */}
        <div
          className={`px-5 pt-5 pb-4 text-center relative overflow-hidden ${
            isWinner
              ? 'bg-gradient-to-b from-[#ecfdf5] to-white'
              : isDraw
              ? 'bg-gradient-to-b from-[#fffbeb] to-white'
              : 'bg-gradient-to-b from-[#f5f0ff] to-white'
          }`}
        >
          <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#c4b5fd]/30 blur-2xl" />
          <div className="absolute -top-8 -left-8 w-28 h-28 rounded-full bg-[#7dd3d3]/30 blur-2xl" />
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.15, 1] }}
            transition={{ duration: 0.45 }}
            className="text-5xl mb-2 relative"
          >
            {isWinner ? '🏆' : isDraw ? '⚖️' : '🤝'}
          </motion.div>
          <h2 className="font-display text-2xl font-extrabold text-[#2b1b4f] relative">
            {isWinner
              ? 'مبروك الفوز يا بطل النحو!'
              : isDraw
              ? 'تعادل رسمي بين اللاعبين'
              : 'مباراة قوية — واصل التدريب!'}
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-[#6e6483] mt-1 relative">
            {isWinner
              ? 'مطابقة دقيقة وتفكير نحوي ممتاز.'
              : isDraw
              ? 'تساوى اللاعبان في النقاط وفي عدد بطاقات الأشكال المتبقية (الكتيّب لا يحدّد كسر تعادل إضافي).'
              : 'راجع أخطاءك وستلاحظ فرقاً واضحاً في المباراة القادمة.'}
          </p>
        </div>

        <div className="px-4 sm:px-5 pb-5 space-y-4 overflow-y-auto">
          <Tabs
            tabs={[
              { id: 'overview', label: 'النتيجة والمكافآت', icon: <Trophy size={14} /> },
              { id: 'summary', label: 'ملخص الأداء', icon: <Target size={14} /> },
            ]}
            active={tab}
            onChange={(id) => setTab(id as any)}
          />

          {tab === 'overview' ? (
            <>
              {/* Score board */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-3xl border-2 border-[#eee5f8] bg-[#faf7ff] p-3.5">
                <div className="text-center">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-white border-2 border-[#c4b5fd] flex items-center justify-center text-2xl overflow-hidden">
                    <CharacterAvatar avatar={player.avatar} customAvatarUrl={player.customAvatarUrl} name={player.name} className="w-full h-full" imgClassName="w-[92%] h-[92%] object-contain" />
                  </div>
                  <div className="text-[11px] font-extrabold text-[#2b1b4f] mt-1.5 truncate">{player.name}</div>
                  <div className="font-display text-3xl font-extrabold text-[#6d28d9] leading-tight">{player.score}</div>
                  <div className="text-[10px] font-bold text-[#857b98]">
                    {player.capturedWords.length} بطاقة + {jokers} جوكر
                  </div>
                </div>
                <div className="text-xs font-black text-[#b8a9d1] px-1">VS</div>
                <div className="text-center">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-white border-2 border-[#a7e8e5] flex items-center justify-center text-2xl overflow-hidden">
                    <CharacterAvatar avatar={opponent.avatar} customAvatarUrl={opponent.customAvatarUrl} name={opponent.name} className="w-full h-full" imgClassName="w-[92%] h-[92%] object-contain" />
                  </div>
                  <div className="text-[11px] font-extrabold text-[#2b1b4f] mt-1.5 truncate">{opponent.name}</div>
                  <div className="font-display text-3xl font-extrabold text-[#0b8484] leading-tight">{opponent.score}</div>
                  <div className="text-[10px] font-bold text-[#857b98]">{opponent.capturedWords.length} بطاقة</div>
                </div>
              </div>

              {/* Rewards */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl border-2 border-[#fde68a] bg-[#fffbeb] p-2.5 text-center">
                  <Zap size={17} className="mx-auto text-[#b45309]" />
                  <div className="text-sm font-black text-[#92400e] mt-1">+{xpEarned} XP</div>
                  <div className="text-[10px] font-bold text-[#857b98]">خبرة</div>
                </div>
                <div className="rounded-2xl border-2 border-[#fde68a] bg-[#fffbeb] p-2.5 text-center">
                  <Coins size={17} className="mx-auto text-[#b45309]" />
                  <div className="text-sm font-black text-[#92400e] mt-1">+{formatArabicNumber(coinsEarned)}</div>
                  <div className="text-[10px] font-bold text-[#857b98]">عملة</div>
                </div>
                <div className="rounded-2xl border-2 border-[#ddd6fe] bg-[#f5f0ff] p-2.5 text-center">
                  <Star size={17} className="mx-auto text-[#6d28d9]" />
                  <div className="text-sm font-black text-[#4c1d95] mt-1">{accuracy}%</div>
                  <div className="text-[10px] font-bold text-[#857b98]">دقة</div>
                </div>
              </div>

              {rewards?.levelUp && (
                <div className="rounded-2xl border-2 border-[#bbf7d0] bg-[#f0fdf4] p-3 text-center text-xs font-extrabold text-[#166534]">
                  🎉 ترقية! وصلت إلى المستوى {rewards.newLevel}
                  {(rewards.newLevel ?? 0) >= 7 ? ' — اللعب أونلاين متاح الآن!' : ''}
                </div>
              )}
              {!!rewards?.newAchievements?.length && (
                <div className="rounded-2xl border-2 border-[#fde68a] bg-[#fffbeb] p-3 text-center text-xs font-extrabold text-[#92400e]">
                  🏅 إنجازات جديدة: {rewards.newAchievements.map((a) => a.title).join('، ')}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-3xl border-2 border-[#eee5f8] bg-[#faf7ff] p-4 space-y-3 text-right">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3 text-center">
                  <div className="text-[10px] font-bold text-[#857b98]">مدة المباراة</div>
                  <div className="text-lg font-black text-[#2b1b4f] inline-flex items-center gap-1 mt-0.5">
                    <Clock size={15} /> {timeFormatted}
                  </div>
                </div>
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3 text-center">
                  <div className="text-[10px] font-bold text-[#857b98]">بطاقات صحيحة</div>
                  <div className="text-lg font-black text-[#0b8484] mt-0.5">{correct}</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3 text-center">
                  <div className="text-[10px] font-bold text-[#857b98]">أخطاء</div>
                  <div className="text-lg font-black text-[#b91c1c] mt-0.5">{mistakes.length}</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#eee5f8] p-3 text-center">
                  <div className="text-[10px] font-bold text-[#857b98]">نقاط الجوكر</div>
                  <div className="text-lg font-black text-[#b45309] mt-0.5">{jokers}</div>
                </div>
              </div>
            </div>
          )}

          {mistakes.length > 0 ? (
            <button type="button" className="btn btn-soft w-full" onClick={onOpenMistakes}>
              <BookOpen size={17} /> راجع أخطاءك النحوية ({mistakes.length})
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2.5 text-center text-xs font-extrabold text-[#166534]">
              🌟 ممتاز! لم ترتكب أي خطأ في هذه المباراة.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" className="btn btn-primary" onClick={onPlayAgain}>
              <RotateCcw size={17} /> العب مجدداً
            </button>
            <button type="button" className="btn btn-soft" onClick={onGoHome}>
              <Home size={17} /> الرئيسية
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
