/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Player, MatchMistake, GameMatchSummary } from '../game/types';
import { AnimatedAvatar } from './AnimatedAvatar';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';

interface VictoryModalProps {
  isOpen: boolean;
  player: Player;
  opponent: Player;
  earnedXP: number;
  mistakes: MatchMistake[];
  summary?: GameMatchSummary;
  onPlayAgain: () => void;
  onGoHome: () => void;
  onOpenMistakes: () => void;
  onWatchAdForDoubleXP?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  isOpen,
  player,
  opponent,
  earnedXP,
  mistakes,
  summary,
  onPlayAgain,
  onGoHome,
  onOpenMistakes,
  onWatchAdForDoubleXP,
}) => {
  const isWinner = player.score >= opponent.score;
  const [activeTab, setActiveTab] = useState<'overview' | 'summary'>('overview');

  useEffect(() => {
    if (isOpen) {
      if (isWinner) {
        soundManager.playVictoryFanfare();
        triggerHaptic('success');

        // Central celebratory confetti
        confetti({
          particleCount: 80,
          spread: 75,
          origin: { y: 0.55 },
          colors: ['#A855F7', '#EC4899', '#3B82F6', '#10B981', '#F59E0B'],
        });

        // Left cannon
        setTimeout(() => {
          confetti({
            particleCount: 50,
            angle: 60,
            spread: 55,
            origin: { x: 0, y: 0.7 },
            colors: ['#8B5CF6', '#10B981', '#FBBF24'],
          });
        }, 220);

        // Right cannon
        setTimeout(() => {
          confetti({
            particleCount: 50,
            angle: 120,
            spread: 55,
            origin: { x: 1, y: 0.7 },
            colors: ['#EC4899', '#06B6D4', '#F59E0B'],
          });
        }, 380);
      } else {
        soundManager.playMatchError();
        triggerHaptic('error');
      }
    }
  }, [isOpen, isWinner]);

  if (!isOpen) return null;

  // Derived or fallback summary values
  const totalAttempts = player.capturedWords.length + mistakes.length;
  const accuracyRate = summary?.accuracyRate ?? (totalAttempts > 0 ? Math.round((player.capturedWords.length / totalAttempts) * 100) : 100);
  const durationSec = summary?.matchDurationSeconds ?? 68;
  const minutes = Math.floor(durationSec / 60);
  const seconds = durationSec % 60;
  const timeFormatted = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  const fastestTime = summary?.fastestMatchTime ? `${Math.floor(summary.fastestMatchTime / 60)}:${(summary.fastestMatchTime % 60).toString().padStart(2, '0')}` : '0:42';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.85, opacity: 0, y: 30 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.85, opacity: 0, y: 30 }}
        className="w-full max-w-md bg-slate-900 border-2 border-purple-500/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-center"
      >
        {/* Header */}
        <div
          className={`p-5 text-white border-b ${
            isWinner
              ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 border-emerald-400/40'
              : 'bg-gradient-to-r from-slate-800 via-purple-900 to-slate-800 border-purple-400/30'
          }`}
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.3, 1] }}
            transition={{ duration: 0.5 }}
            className="text-5xl mb-2"
          >
            {isWinner ? '🏆' : '🤝'}
          </motion.div>
          <h3 className="text-2xl font-black">{isWinner ? 'مبروك الفوز يا بطل النحو!' : 'مباراة شيقة ومحاولة رائعة!'}</h3>
          <p className="text-xs text-white/90 mt-1 font-bold">
            {isWinner ? 'أداء نحوي رائع وتفوق ساحق في المطابقة!' : 'استمر في الممارسة لتصبح خبيراً في الإعراب'}
          </p>
        </div>

        {/* Tab Toggle: Result Overview vs Deep Summary */}
        <div className="flex border-b border-slate-800 bg-slate-950/50 p-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setActiveTab('overview');
            }}
            className={`flex-1 py-2 text-xs font-black rounded-xl transition-all cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            🎮 النتيجة والخبرة
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              setActiveTab('summary');
            }}
            className={`flex-1 py-2 text-xs font-black rounded-xl transition-all cursor-pointer ${
              activeTab === 'summary'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            📊 ملخص الأداء والإحصائيات
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
          {activeTab === 'overview' ? (
            <>
              {/* Scores showdown with Animated Avatars */}
              <div className="flex items-center justify-around bg-slate-800/80 p-4 rounded-2xl border border-slate-700">
                {/* Player */}
                <div className="flex flex-col items-center">
                  <AnimatedAvatar avatar={player.avatar} size="md" level={player.level} state={isWinner ? 'success' : 'idle'} showSuccessGlow={isWinner} />
                  <span className="text-xs font-black text-white mt-2">{player.name}</span>
                  <div className="text-3xl font-black text-emerald-400 mt-0.5">{player.score}</div>
                  <span className="text-[10px] text-slate-400 font-bold">
                    {player.capturedWords.length} كارت + {player.score - player.capturedWords.length} جوكر
                  </span>
                </div>

                <div className="text-xl font-black text-slate-500">VS</div>

                {/* Opponent */}
                <div className="flex flex-col items-center">
                  <AnimatedAvatar avatar={opponent.avatar} size="md" level={opponent.level} state={!isWinner ? 'success' : 'idle'} showSuccessGlow={!isWinner} />
                  <span className="text-xs font-black text-white mt-2">{opponent.name}</span>
                  <div className="text-3xl font-black text-purple-400 mt-0.5">{opponent.score}</div>
                  <span className="text-[10px] text-slate-400 font-bold">
                    {opponent.capturedWords.length} كارت + {opponent.score - opponent.capturedWords.length} جوكر
                  </span>
                </div>
              </div>

              {/* XP Gained & Rewarded Ad to Double XP */}
              <div className="bg-gradient-to-r from-amber-500/20 to-purple-500/20 border border-amber-500/40 p-3.5 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">⚡</span>
                  <span className="text-xs font-black text-white">الخبرة المكتسبة (XP):</span>
                </div>
                <span className="text-lg font-black text-amber-400">+{earnedXP} XP</span>
              </div>

              {onWatchAdForDoubleXP && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    triggerHaptic('medium');
                    onWatchAdForDoubleXP();
                  }}
                  className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 cursor-pointer transition-all"
                >
                  <span>🎥</span>
                  <span>ضاعف نقاط الخبرة (+{earnedXP} XP) بمشاهدة إعلان AdMob</span>
                </motion.button>
              )}
            </>
          ) : (
            /* Summary Component (ملخص أداء البطل) */
            <div className="space-y-3 text-right">
              <div className="p-3 bg-slate-950/70 border border-indigo-500/30 rounded-2xl space-y-2.5">
                <h4 className="text-xs font-black text-indigo-300 flex items-center justify-between border-b border-slate-800 pb-1.5">
                  <span>📈 تقرير الأداء النحوي:</span>
                  <span className="font-mono text-emerald-400">{accuracyRate}% دقة</span>
                </h4>

                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block font-bold">دقة الإجابات (Accuracy)</span>
                    <span className="text-lg font-black text-emerald-400 font-mono">{accuracyRate}%</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block font-bold">مدة المباراة الحالية</span>
                    <span className="text-lg font-black text-amber-300 font-mono">{timeFormatted}</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block font-bold">أسرع وقت مباراة قياسي</span>
                    <span className="text-base font-black text-purple-300 font-mono">{fastestTime} ⚡</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block font-bold">الكروت الصحيحة الملتقطة</span>
                    <span className="text-base font-black text-cyan-300 font-mono">{player.capturedWords.length} كروت</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs text-slate-300 px-1">
                  <span>أخطاء وقعت فيها: <span className="font-mono text-red-400 font-bold">{mistakes.length}</span></span>
                  <span>كروت الجوكر والملك: <span className="font-mono text-amber-400 font-bold">{player.jokersPlayed?.length || 0}</span></span>
                </div>
              </div>
            </div>
          )}

          {/* Dedicated "تعلم من أخطائك" Section Post-Game */}
          {mistakes.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onOpenMistakes();
              }}
              className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-indigo-900 via-purple-900 to-indigo-950 hover:from-indigo-800 border-2 border-indigo-400 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-all"
            >
              <span>📖</span>
              <span>مراجعة أخطائك النحوية وتفسيرها العلمي ({mistakes.length})</span>
            </button>
          ) : (
            <div className="p-2 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
              🌟 ممتاز! لم ترتكب أي أخطاء في هذه المباراة
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onPlayAgain();
              }}
              className="py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-sm shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
            >
              العب مجدداً 🔄
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onGoHome();
              }}
              className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-black text-sm transition-all cursor-pointer"
            >
              الرئيسية 🏠
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
