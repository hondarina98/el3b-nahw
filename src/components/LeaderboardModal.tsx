/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { UserProfile } from '../game/types';
import { getAllAccounts } from '../utils/auth';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  userProfile,
}) => {
  if (!isOpen) return null;

  // Real accounts only - no fake or imagined data
  const accounts = getAllAccounts();

  // Consolidate profiles
  const profilesMap: Record<string, { id: string; name: string; username: string; avatar: string; customAvatarUrl?: string; level: number; xp: number }> = {};

  // Add all registered real accounts
  accounts.forEach((acc) => {
    profilesMap[acc.id] = {
      id: acc.id,
      name: acc.name || acc.username,
      username: acc.username,
      avatar: acc.profile.avatar,
      customAvatarUrl: acc.profile.customAvatarUrl,
      level: acc.profile.level,
      xp: acc.profile.xp,
    };
  });

  // Ensure current user is present with their latest live stats
  profilesMap[userProfile.id] = {
    id: userProfile.id,
    name: userProfile.name || userProfile.username,
    username: userProfile.username,
    avatar: userProfile.avatar,
    customAvatarUrl: userProfile.customAvatarUrl,
    level: userProfile.level,
    xp: userProfile.xp,
  };

  // Sort descending by XP
  const sortedPlayers = Object.values(profilesMap).sort((a, b) => b.xp - a.xp);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-lg bg-slate-900 border-2 border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-700 via-yellow-600 to-amber-800 p-5 text-white flex items-center justify-between border-b border-amber-400/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🏆</span>
            <div>
              <h3 className="text-xl font-black">لوحة الصدارة العالمية</h3>
              <p className="text-xs text-amber-100">الترتيب الفعلي للاعبين الحقيقيين بحسب نقاط الخبرة (XP)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Real Status Notice */}
        <div className="p-3 bg-amber-950/40 border-b border-amber-500/20 px-4 text-xs text-amber-200/90 flex items-center gap-2">
          <span>ℹ️</span>
          <span>
            {sortedPlayers.length === 1
              ? 'أنت اللاعب المسجل الوحيد حالياً. حصدت الصدارة بجدارة!'
              : `إجمالي اللاعبين المسجلين الفعليين: ${sortedPlayers.length} أبطال.`}
          </span>
        </div>

        {/* Leaderboard rows */}
        <div className="p-4 space-y-2.5 overflow-y-auto no-scrollbar flex-1">
          {sortedPlayers.map((item, index) => {
            const rank = index + 1;
            const isCurrent = item.id === userProfile.id;
            const badge = rank === 1 ? '👑' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;

            return (
              <div
                key={item.id}
                className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                  isCurrent
                    ? 'bg-purple-950/70 border-purple-500 ring-2 ring-purple-400/50 shadow-lg'
                    : 'bg-slate-800/60 border-slate-700/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 text-center font-black text-sm text-amber-400">
                    {badge}
                  </div>
                  <div className="w-11 h-11 rounded-full bg-slate-700/80 flex items-center justify-center overflow-hidden text-2xl border border-slate-600">
                    {item.customAvatarUrl ? (
                      <img src={item.customAvatarUrl} alt={item.username} className="w-full h-full object-cover" />
                    ) : (
                      <span>{item.avatar}</span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white text-sm">
                        {item.name}
                      </span>
                      {isCurrent && (
                        <span className="bg-purple-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                          أنت
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 block font-sans">
                      @{item.username}
                    </span>
                  </div>
                </div>

                <div className="text-left">
                  <span className="text-sm font-black text-amber-400 block">
                    {item.xp} XP
                  </span>
                  <span className="text-[11px] text-slate-400 font-bold">
                    مستوى {item.level}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="p-3 bg-slate-950/60 border-t border-slate-800 text-center text-xs text-slate-400">
          تُحدث نقاط لوحة الصدارة العالمية تلقائياً بعد كل مباراة تفوز بها.
        </div>
      </motion.div>
    </div>
  );
};
