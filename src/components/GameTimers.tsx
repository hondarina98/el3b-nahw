/**
 * Isolated clock-driven HUD components.
 * They own their 250ms tickers so counting down never re-renders the player's
 * hand, the board cards or the rest of GameBoard.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Bomb, Hourglass } from 'lucide-react';
import { WordCard } from '../game/types';

/* ------------------------------------------------------------------ */
/* TurnTimer                                                           */
/* ------------------------------------------------------------------ */

interface TurnTimerProps {
  /** Local Date.now() timestamp when the current turn expires. 0/null = no timer / inactive. */
  deadline: number | null;
  totalSeconds: number;
  active: boolean;
  paused: boolean;
  duelActive: boolean;
  onTimeout: () => void;
}

export const TurnTimer: React.FC<TurnTimerProps> = ({ deadline, totalSeconds, active, paused, duelActive, onTimeout }) => {
  const [now, setNow] = useState<number>(() => Date.now());
  const firedForRef = useRef<number>(0);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const ticking = !!deadline && deadline > 0 && active && !paused && !duelActive;

  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [ticking, deadline]);

  useEffect(() => {
    if (deadline && deadline !== firedForRef.current) firedForRef.current = 0;
  }, [deadline]);

  useEffect(() => {
    if (!ticking || !deadline) return;
    if (now >= deadline && firedForRef.current !== deadline) {
      firedForRef.current = deadline;
      onTimeoutRef.current();
    }
  }, [now, ticking, deadline]);

  // Infinite-turn display (training / unlimited mode or opponent's turn when no clock is shown).
  if (!deadline || totalSeconds <= 0) {
    return (
      <div className="hidden min-[400px]:flex flex-col items-center" aria-label="بلا حد زمني">
        <div className="relative w-11 h-11 flex items-center justify-center">
          <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="18" stroke="#efe7f8" strokeWidth="4.5" fill="none" />
          </svg>
          <span className="absolute text-[13px] font-black text-[#2b1b4f]">∞</span>
        </div>
      </div>
    );
  }

  const msLeft = Math.max(0, deadline - now);
  const remaining = Math.ceil(msLeft / 1000);
  const percent = active ? Math.max(0, Math.min(100, (msLeft / (totalSeconds * 1000)) * 100)) : 0;

  return (
    <div
      className="hidden min-[400px]:flex flex-col items-center"
      role="timer"
      aria-label={active ? `الوقت المتبقي ${remaining} ثانية` : 'مؤقت الدور'}
    >
      <div className="relative w-11 h-11 flex items-center justify-center">
        <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" r="18" stroke="#efe7f8" strokeWidth="4.5" fill="none" />
          {active && (
            <circle
              cx="22"
              cy="22"
              r="18"
              stroke={percent < 30 ? '#dc2626' : '#0ea5a5'}
              strokeWidth="4.5"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={113}
              strokeDashoffset={113 - (113 * percent) / 100}
              style={{ transition: 'stroke-dashoffset 0.25s linear' }}
            />
          )}
        </svg>
        <span className="absolute text-[11px] font-black text-[#2b1b4f]">{active ? remaining : '…'}</span>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* BombBanner                                                          */
/* ------------------------------------------------------------------ */

interface BombBannerProps {
  bomb: { holder: 'me' | 'opponent'; expiresAt: number; word: WordCard } | null;
  offsetMs: number;
  opponentTitle: string;
  canPass: boolean;
  onPass: () => void;
  onExpire: (expiresAt: number) => void;
}

export const BombBanner: React.FC<BombBannerProps> = ({ bomb, offsetMs, opponentTitle, canPass, onPass, onExpire }) => {
  const [now, setNow] = useState<number>(() => Date.now());
  const firedRef = useRef<number>(0);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (!bomb) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [bomb?.expiresAt]);

  const remaining = bomb ? Math.max(0, Math.ceil((bomb.expiresAt - (now + offsetMs)) / 1000)) : 0;

  useEffect(() => {
    if (!bomb) return;
    if (now + offsetMs >= bomb.expiresAt && firedRef.current !== bomb.expiresAt) {
      firedRef.current = bomb.expiresAt;
      onExpireRef.current(bomb.expiresAt);
    }
  }, [now, offsetMs, bomb?.expiresAt]);

  if (!bomb) return null;

  return (
    <div
      className={`px-3 py-2 border-b-2 flex items-center justify-between gap-2 flex-wrap ${
        remaining <= 4 ? 'bg-[#dc2626] border-[#991b1b] text-white' : 'bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
        <Bomb size={18} className={remaining <= 4 ? 'animate-bounce' : ''} />
        <span>
          القنبلة الموقوتة: {remaining} ث • بيد {bomb.holder === 'me' ? 'أنت' : opponentTitle}
        </span>
      </div>
      {bomb.holder === 'me' && canPass && (
        <button
          type="button"
          onClick={onPass}
          className="btn btn-sm bg-[#f5b324] text-[#2b1b4f] border-[#d9970f] shadow-none hover:bg-[#fbbf3c]"
        >
          مرّرها للخصم (5 ث) ←
        </button>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* FogCountdownBanner                                                  */
/* ------------------------------------------------------------------ */

interface FogCountdownBannerProps {
  active: boolean;
  fogRevealUntil: number;
  round: number;
  offsetMs: number;
  onReveal: () => void;
}

export const FogCountdownBanner: React.FC<FogCountdownBannerProps> = ({ active, fogRevealUntil, round, offsetMs, onReveal }) => {
  const [now, setNow] = useState<number>(() => Date.now());
  const firedForRef = useRef<number>(0);
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  const counting = active && fogRevealUntil > 0 && now + offsetMs < fogRevealUntil;

  useEffect(() => {
    if (!active || fogRevealUntil <= 0) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [active, fogRevealUntil]);

  useEffect(() => {
    if (!active || fogRevealUntil <= 0) return;
    if (now + offsetMs >= fogRevealUntil && firedForRef.current !== fogRevealUntil) {
      firedForRef.current = fogRevealUntil;
      onRevealRef.current();
    }
  }, [now, offsetMs, active, fogRevealUntil]);

  if (!counting) return null;
  const countdown = Math.max(0, Math.ceil((fogRevealUntil - (now + offsetMs)) / 1000));
  return (
    <div
      className="px-3 py-2 bg-gradient-to-l from-[#4c1d95] to-[#6d28d9] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 text-center border-b-2 border-[#3b1580]"
      role="status"
    >
      <Hourglass size={16} />
      <span>
        ضباب الذاكرة: احفظ مواقع الكلمات قبل أن تنقلب (الجولة {round} — {countdown} ث)
      </span>
    </div>
  );
};
