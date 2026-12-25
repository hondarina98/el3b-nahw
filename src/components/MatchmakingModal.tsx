/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Users,
  Bot,
  Timer,
  GraduationCap,
  Crown,
  Bomb,
  CloudFog,
  Zap,
  Copy,
  Check,
  Search,
  KeyRound,
  Plus,
  X,
  ShieldAlert,
  Sparkles,
  Lock,
} from 'lucide-react';
import { GameMode, UserProfile, BotDifficulty, DeckSizeOption, SpecialFeaturesConfig, GrammarCategory, MatchSnapshot } from '../game/types';
import { BOT_PROFILES, CATEGORY_META } from '../game/data';
import { calculateLevelAndXP } from '../game/rules';
import { soundManager } from '../utils/sound';
import { Modal, Alert, Spinner, Toggle } from './ui/Primitives';
import {
  createOnlineRoom,
  joinOnlineRoom,
  cancelOnlineRoom,
  getOnlineRoomState,
  findOnlineMatch,
  getQueueStatus,
  cancelOnlineMatchmaking,
} from '../services/multiplayer';
import { ApiError } from '../api/client';

interface MatchmakingModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  initialMode?: GameMode | null;
  initialFocusCategory?: GrammarCategory | null;
  inline?: boolean;
  onStartGame: (
    mode: GameMode,
    opponent: { name: string; avatar: string; customAvatarUrl?: string; level: number; isBot: boolean },
    turnTimeSeconds: number,
    options?: {
      deckSize?: DeckSizeOption;
      botDifficulty?: BotDifficulty;
      specialFeatures?: SpecialFeaturesConfig;
      focusCategory?: GrammarCategory | null;
      onlineRoomCode?: string;
      onlineRole?: 'host' | 'guest';
      onlineInitialState?: MatchSnapshot | null;
    }
  ) => void;
}

const DIFFICULTIES: Array<{ id: BotDifficulty; label: string; desc: string; icon: string; tone: string }> = [
  { id: 'easy', label: 'سهل', desc: 'بطيء وأحياناً يخطئ — مثالي للمبتدئين', icon: '🌱', tone: 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]' },
  { id: 'medium', label: 'متوسط', desc: 'يفهم الحركات ويحافظ على الجوكر', icon: '🦉', tone: 'bg-[#eff6ff] border-[#bfdbfe] text-[#1d4ed8]' },
  { id: 'hard', label: 'صعب', desc: 'يحلل الموقف ويختار الحركة الأعلى نقاطاً', icon: '🦁', tone: 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]' },
  { id: 'legendary', label: 'أسطوري', desc: 'أفضل منطق متاح، بلا أخطاء ولا غش', icon: '👑', tone: 'bg-[#faf5ff] border-[#e9d5ff] text-[#7e22ce]' },
];

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  initialMode = null,
  initialFocusCategory = null,
  inline = false,
  onStartGame,
}) => {
  const [mode, setMode] = useState<'bot' | 'blitz' | 'expert' | 'tutorial' | 'online'>('bot');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [deckSize, setDeckSize] = useState<DeckSizeOption>('large');
  const [turnSeconds, setTurnSeconds] = useState<number>(30);
  const [specialFeatures, setSpecialFeatures] = useState<SpecialFeaturesConfig>({
    tickingBomb: false,
    fogOfWar: false,
    suddenDeathDuel: false,
  });
  const [focusCategory, setFocusCategory] = useState<GrammarCategory | null>(initialFocusCategory || null);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Online states
  const [onlineView, setOnlineView] = useState<'options' | 'waiting_room' | 'join' | 'searching'>('options');
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomRemaining, setRoomRemaining] = useState(300);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [searchSeconds, setSearchSeconds] = useState(0);

  const userLevel = calculateLevelAndXP(userProfile.xp || 0).level;
  const onlineUnlocked = !!userProfile.isAdmin || userLevel >= 7;

  const waitingRoomRef = useRef<string | null>(null);
  const searchingRef = useRef(false);
  const startedRef = useRef(false);

  const cleanupOnline = () => {
    if (waitingRoomRef.current) {
      cancelOnlineRoom(waitingRoomRef.current).catch(() => {});
      waitingRoomRef.current = null;
    }
    if (searchingRef.current) {
      cancelOnlineMatchmaking().catch(() => {});
      searchingRef.current = false;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      cleanupOnline();
      return;
    }
    startedRef.current = false;
    setError(null);
    setBusy(false);
    setOnlineView('options');
    setRoomCode(null);
    setJoinCode('');
    setCopied(false);
    setSearchSeconds(0);
    setFocusCategory(initialFocusCategory || null);
    if (initialMode === 'tutorial') setMode('tutorial');
    else if (initialMode === 'blitz') {
      setMode('blitz');
      setDeckSize('small');
      setTurnSeconds(15);
    } else if (initialMode === 'expert') {
      setMode('expert');
      setBotDifficulty('hard');
    } else if (initialMode === 'multiplayer') {
      setMode('online');
    } else {
      setMode('bot');
    }
    return () => {
      cleanupOnline();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode, initialFocusCategory]);

  /* ---------------- Waiting room polling ---------------- */
  useEffect(() => {
    if (!isOpen || onlineView !== 'waiting_room' || !roomCode) return;
    let cancelled = false;
    const startedAt = Date.now();
    const poll = async () => {
      try {
        const res = await getOnlineRoomState(roomCode);
        if (cancelled || startedRef.current) return;
        if (res.status === 'playing' && res.state && res.room.guest) {
          startedRef.current = true;
          soundManager.playMatchSuccess();
          waitingRoomRef.current = null;
          onStartGame(
            'multiplayer',
            { name: res.room.guest.name, avatar: res.room.guest.avatar, level: res.room.guest.level, isBot: false },
            30,
            { onlineRoomCode: roomCode, onlineRole: 'host', onlineInitialState: res.state, deckSize: 'large' }
          );
        } else if (res.status === 'cancelled') {
          setError(res.room?.cancelReason || 'انتهت صلاحية الغرفة.');
          waitingRoomRef.current = null;
          setRoomCode(null);
          setOnlineView('options');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          setError(err.message);
          waitingRoomRef.current = null;
          setRoomCode(null);
          setOnlineView('options');
        }
      }
    };
    poll();
    const interval = setInterval(() => {
      poll();
      setRoomRemaining(Math.max(0, 300 - Math.floor((Date.now() - startedAt) / 1000)));
    }, 1500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOpen, onlineView, roomCode, onStartGame]);

  /* ---------------- Random queue polling ---------------- */
  useEffect(() => {
    if (!isOpen || onlineView !== 'searching') return;
    let cancelled = false;
    const startedAt = Date.now();
    const poll = async () => {
      try {
        const res = await getQueueStatus();
        if (cancelled || startedRef.current) return;
        if (res.status === 'matched' && res.state && res.roomCode) {
          startedRef.current = true;
          searchingRef.current = false;
          soundManager.playMatchSuccess();
          onStartGame(
            'multiplayer',
            {
              name: res.room?.guest?.name || 'لاعب أونلاين',
              avatar: res.room?.guest?.avatar || '🎓',
              level: res.room?.guest?.level || 7,
              isBot: false,
            },
            30,
            { onlineRoomCode: res.roomCode, onlineRole: res.role || 'guest', onlineInitialState: res.state, deckSize: 'large' }
          );
        }
      } catch {
        // transient polling error
      }
    };
    poll();
    const interval = setInterval(() => {
      poll();
      setSearchSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOpen, onlineView, onStartGame]);

  if (!isOpen) return null;

  const handleClose = () => {
    cleanupOnline();
    onClose();
  };

  const startBotGame = (forcedMode?: 'bot' | 'blitz' | 'expert' | 'tutorial') => {
    const m = forcedMode || (mode === 'online' ? 'bot' : mode);
    setError(null);
    if (m === 'tutorial') {
      onStartGame(
        'tutorial',
        { name: 'المعلم النحوي (تدريب موجّه)', avatar: '🦉', level: 1, isBot: true },
        0,
        {
          deckSize: 'small',
          botDifficulty: 'easy',
          specialFeatures: { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false },
          focusCategory,
        }
      );
      return;
    }
    const difficulty: BotDifficulty = m === 'expert' ? (botDifficulty === 'easy' ? 'hard' : botDifficulty) : botDifficulty;
    const profile = BOT_PROFILES[difficulty];
    const effectiveDeck: DeckSizeOption = m === 'blitz' ? 'small' : deckSize;
    const effectiveTurn = m === 'blitz' ? 15 : turnSeconds;
    const features: SpecialFeaturesConfig =
      m === 'expert'
        ? specialFeatures
        : specialFeatures;
    soundManager.playCardDraw();
    onStartGame(
      m,
      { name: profile.name, avatar: profile.avatar, level: profile.level, isBot: true },
      effectiveTurn,
      { deckSize: effectiveDeck, botDifficulty: difficulty, specialFeatures: features, focusCategory: null }
    );
  };

  const ensureOnline = () => {
    if (!onlineUnlocked) {
      setError(`🔒 اللعب أونلاين مع لاعب حقيقي يتطلب المستوى 7. مستواك الحالي ${userLevel} — العب ضد البوت لكسب XP.`);
      soundManager.playMatchError();
      return false;
    }
    return true;
  };

  const handleCreateRoom = async () => {
    if (!ensureOnline()) return;
    setError(null);
    setBusy(true);
    const res = await createOnlineRoom();
    setBusy(false);
    if (!res.success || !res.roomCode) {
      setError(res.error || 'تعذر إنشاء الغرفة.');
      soundManager.playMatchError();
      return;
    }
    waitingRoomRef.current = res.roomCode;
    setRoomCode(res.roomCode);
    setRoomRemaining(300);
    setOnlineView('waiting_room');
    soundManager.playCardSelect();
  };

  const handleCopy = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('تعذر النسخ التلقائي. انسخ الرمز يدوياً.');
    }
  };

  const handleCancelRoom = async () => {
    if (roomCode) await cancelOnlineRoom(roomCode);
    waitingRoomRef.current = null;
    setRoomCode(null);
    setOnlineView('options');
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureOnline()) return;
    const code = joinCode.trim();
    if (!/^\d{4}$/.test(code)) {
      setError('رمز الغرفة يتكون من 4 أرقام.');
      return;
    }
    setError(null);
    setBusy(true);
    const res = await joinOnlineRoom(code);
    setBusy(false);
    if (!res.success || !res.state || !res.room) {
      setError(res.error || 'تعذر الانضمام إلى الغرفة.');
      soundManager.playMatchError();
      return;
    }
    startedRef.current = true;
    soundManager.playMatchSuccess();
    onStartGame(
      'multiplayer',
      { name: res.room.host.name, avatar: res.room.host.avatar, level: res.room.host.level, isBot: false },
      30,
      { onlineRoomCode: code, onlineRole: 'guest', onlineInitialState: res.state, deckSize: 'large' }
    );
  };

  const handleFindMatch = async () => {
    if (!ensureOnline()) return;
    setError(null);
    setBusy(true);
    const res = await findOnlineMatch();
    setBusy(false);
    if (!res.success) {
      setError(res.error || 'تعذر البحث عن لاعبين.');
      soundManager.playMatchError();
      return;
    }
    if (res.matched && res.roomCode && res.state) {
      startedRef.current = true;
      soundManager.playMatchSuccess();
      onStartGame(
        'multiplayer',
        {
          name: res.room?.host?.name || 'لاعب أونلاين',
          avatar: res.room?.host?.avatar || '🎓',
          level: res.room?.host?.level || 7,
          isBot: false,
        },
        30,
        { onlineRoomCode: res.roomCode, onlineRole: 'guest', onlineInitialState: res.state, deckSize: 'large' }
      );
      return;
    }
    searchingRef.current = true;
    setSearchSeconds(0);
    setOnlineView('searching');
  };

  const handleCancelSearch = async () => {
    searchingRef.current = false;
    await cancelOnlineMatchmaking();
    setOnlineView('options');
  };

  const modeCards: Array<{ id: 'bot' | 'blitz' | 'expert' | 'tutorial' | 'online'; title: string; desc: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'bot', title: 'ضد البوت', desc: 'اختر مستوى الصعوبة والإعدادات', icon: <Bot size={20} /> },
    { id: 'blitz', title: 'مباراة خاطفة', desc: '15 ثانية للدور و20 بطاقة', icon: <Timer size={20} /> },
    { id: 'expert', title: 'وضع الخبراء', desc: 'بدون الجوكر الذهبي والفضيين', icon: <Crown size={20} /> },
    { id: 'tutorial', title: 'تدريب موجّه', desc: 'بلا طاقة ولا مهلة زمنية', icon: <GraduationCap size={20} /> },
    { id: 'online', title: 'أونلاين', desc: onlineUnlocked ? 'خصم حقيقي أو غرفة خاصة' : 'يتطلب المستوى 7', icon: onlineUnlocked ? <Users size={20} /> : <Lock size={20} /> },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="اختر المباراة"
      subtitle="كل الأوضاع تلعب بالقواعد نفسها؛ الفرق في الخصم والإعدادات."
      icon={<Sparkles size={22} />}
      size="lg"
      inline={inline}
      closable={!inline}
      closeOnBackdrop={!inline}
    >
      <div className="space-y-4">
        {error && (
          <Alert type="error">
            <div className="flex items-start justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} aria-label="إغلاق التنبيه"><X size={14} /></button>
            </div>
          </Alert>
        )}

        {onlineView !== 'options' ? (
          <div className="space-y-4">
            {onlineView === 'waiting_room' && (
              <div className="surface p-5 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-[#ede9fe] flex items-center justify-center text-3xl">🎟️</div>
                <div>
                  <h3 className="font-display text-xl font-extrabold">غرفتك جاهزة!</h3>
                  <p className="text-xs sm:text-sm font-semibold text-[#6e6483] mt-1">شارك الرمز مع صديق ليدخل معك. تنتهي صلاحية الرمز خلال 5 دقائق.</p>
                </div>
                <div className="inline-flex items-center gap-3 rounded-3xl border-2 border-dashed border-[#c4b5fd] bg-[#faf7ff] px-6 py-3">
                  <span className="font-display text-4xl font-extrabold tracking-[0.35em] text-[#4c1d95]" dir="ltr">{roomCode}</span>
                  <button type="button" className="icon-btn" onClick={handleCopy} aria-label="نسخ الرمز" title="نسخ الرمز">
                    {copied ? <Check size={18} className="text-[#16a34a]" /> : <Copy size={18} />}
                  </button>
                </div>
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#6e6483]">
                  <Spinner className="w-4 h-4" /> في انتظار انضمام اللاعب الآخر… ({Math.floor(roomRemaining / 60)}:{String(roomRemaining % 60).padStart(2, '0')})
                </div>
                <button type="button" className="btn btn-soft w-full" onClick={handleCancelRoom}>إلغاء الغرفة</button>
              </div>
            )}

            {onlineView === 'searching' && (
              <div className="surface p-6 text-center space-y-4">
                <div className="w-20 h-20 mx-auto rounded-full border-4 border-[#e9dff5] border-t-[#6d28d9] animate-spin" />
                <div>
                  <h3 className="font-display text-xl font-extrabold">نبحث عن خصم مناسب…</h3>
                  <p className="text-xs sm:text-sm font-semibold text-[#6e6483] mt-1 leading-relaxed">
                    نبحث عن لاعب حقيقي بانتظار المنافسة. بانتظار {searchSeconds} ثانية — يمكنك إلغاء البحث في أي وقت.
                  </p>
                </div>
                <button type="button" className="btn btn-soft w-full" onClick={handleCancelSearch}>إلغاء البحث</button>
              </div>
            )}

            {onlineView === 'join' && (
              <form onSubmit={handleJoinRoom} className="surface p-5 space-y-4">
                <div className="text-center space-y-1">
                  <div className="text-3xl">🔑</div>
                  <h3 className="font-display text-lg font-extrabold">الانضمام إلى غرفة</h3>
                  <p className="text-xs font-semibold text-[#6e6483]">أدخل رمز الغرفة المكوّن من 4 أرقام الذي شاركه صديقك.</p>
                </div>
                <input
                  className="input text-center text-2xl font-black tracking-[0.5em]"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  inputMode="numeric"
                  dir="ltr"
                  autoFocus
                  aria-label="رمز الغرفة"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-soft" onClick={() => { setOnlineView('options'); setError(null); }}>رجوع</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner className="w-5 h-5 !text-white" /> : 'دخول الغرفة'}</button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Mode selector */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {modeCards.map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode(m.id);
                      setError(null);
                      if (m.id === 'online' && !onlineUnlocked) ensureOnline();
                      if (m.id === 'blitz') setDeckSize('small');
                    }}
                    className={`rounded-2xl border-2 p-3 text-right transition-all min-h-[92px] flex flex-col justify-between gap-1.5 ${
                      active ? 'border-[#6d28d9] bg-[#f5f0ff] shadow-sm' : 'border-[#e9dff5] bg-white hover:border-[#c4b5fd]'
                    } ${m.id === 'online' && !onlineUnlocked ? 'opacity-75' : ''}`}
                    aria-pressed={active}
                  >
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${active ? 'bg-[#6d28d9] text-white' : 'bg-[#f5f0fb] text-[#6d28d9]'}`}>{m.icon}</span>
                    <span>
                      <span className="block text-xs font-extrabold text-[#2b1b4f]">{m.title}</span>
                      <span className="block text-[10px] font-bold text-[#857b98] leading-tight mt-0.5">{m.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* ONLINE PANEL */}
            {mode === 'online' && (
              <div className="space-y-3">
                {!onlineUnlocked ? (
                  <div className="surface p-5 text-center space-y-3 border-[#fde68a] bg-[#fffbeb]">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-white border border-[#fde68a] flex items-center justify-center"><Lock size={24} className="text-[#b45309]" /></div>
                    <h3 className="font-display text-lg font-extrabold text-[#78350f]">اللعب أونلاين يُفتح عند المستوى 7</h3>
                    <p className="text-xs sm:text-sm font-semibold text-[#92400e] leading-relaxed">
                      مستواك الحالي <strong>{userLevel}</strong>. العب ضد البوت واكسب نقاط الخبرة للوصول إلى المستوى 7. الخادم يتحقق من المستوى ولا يمكن تجاوزه من الواجهة.
                    </p>
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={() => {
                        setMode('bot');
                        setError(null);
                      }}
                    >
                      التدرب ضد البوت أولاً
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="surface p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-extrabold text-[#2b1b4f] text-sm">مباراة سريعة مع لاعب حقيقي</h3>
                          <p className="text-[11px] font-bold text-[#6e6483]">نبحث لك عن خصم في غرفة تلقائية بقواعد اللعبة الكاملة.</p>
                        </div>
                        <span className="chip bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]">مفتوح ✓</span>
                      </div>
                      <button type="button" className="btn btn-teal w-full" onClick={handleFindMatch} disabled={busy}>
                        {busy ? <Spinner className="w-5 h-5 !text-white" /> : (<><Search size={18} /> بحث عن خصم</>)}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="surface p-4 space-y-2.5">
                        <div className="flex items-center gap-2 text-sm font-extrabold text-[#2b1b4f]"><Plus size={17} className="text-[#6d28d9]" /> إنشاء غرفة خاصة</div>
                        <p className="text-[11px] font-bold text-[#6e6483] leading-relaxed">احصل على رمز من 4 أرقام وشاركه مع صديق. صالح 5 دقائق.</p>
                        <button type="button" className="btn btn-soft w-full btn-sm" onClick={handleCreateRoom} disabled={busy}>إنشاء غرفة</button>
                      </div>
                      <div className="surface p-4 space-y-2.5">
                        <div className="flex items-center gap-2 text-sm font-extrabold text-[#2b1b4f]"><KeyRound size={17} className="text-[#0ea5a5]" /> الانضمام برمز</div>
                        <p className="text-[11px] font-bold text-[#6e6483] leading-relaxed">أدخل رمز غرفة صديقك للانضمام إليه مباشرة.</p>
                        <button type="button" className="btn btn-soft w-full btn-sm" onClick={() => { setError(null); setOnlineView('join'); }}>لدي رمز غرفة</button>
                      </div>
                    </div>
                    <p className="text-[10px] font-bold text-[#857b98] text-center">المباريات الأونلاين تشمل القنبلة الموقوتة والمبارزة الخاطفة بقواعد الخادم نفسها.</p>
                  </>
                )}
              </div>
            )}

            {/* TUTORIAL PANEL */}
            {mode === 'tutorial' && (
              <div className="surface p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <GraduationCap size={20} className="text-[#6d28d9]" />
                  <h3 className="font-extrabold text-[#2b1b4f]">تدريب موجّه — بلا طاقة ولا مهلة</h3>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed">
                  اختر نوعاً نحوياً للتركيز عليه (اختياري)، أو اتركه «شامل» لتدريب كل الأنواع. تظهر تلميحات الكلمات أثناء التدريب فقط.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusCategory(null)}
                    className={`rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${focusCategory === null ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'}`}
                  >
                    شامل
                  </button>
                  {CATEGORY_META.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFocusCategory(m.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-extrabold border-2 ${focusCategory === m.id ? 'border-[#6d28d9] bg-[#f5f0ff] text-[#4c1d95]' : 'border-[#e9dff5] bg-white text-[#6e6483]'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-primary w-full" onClick={() => startBotGame('tutorial')}>
                  <GraduationCap size={18} /> ابدأ التدريب
                </button>
              </div>
            )}

            {/* BOT / BLITZ / EXPERT PANEL */}
            {(mode === 'bot' || mode === 'blitz' || mode === 'expert') && (
              <div className="space-y-4">
                {mode === 'expert' && (
                  <Alert type="info">وضع الخبراء: تُستبعد البطاقات الخاصة (الجوكر الذهبي والجوكران الفضيان) من بنك الأشكال — اللعب الخالص بمطابقة الأنواع فقط.</Alert>
                )}
                {mode === 'blitz' && (
                  <Alert type="warning">المباراة الخاطفة: 15 ثانية فقط لكل دور و20 بطاقة كلمة. فكّر بسرعة!</Alert>
                )}

                <div>
                  <div className="section-title mb-2">مستوى الخصم (البوت)</div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setBotDifficulty(d.id)}
                        className={`rounded-2xl border-2 p-3 text-right transition-all min-h-[104px] ${
                          botDifficulty === d.id ? 'border-[#6d28d9] bg-[#f5f0ff]' : 'border-[#e9dff5] bg-white hover:border-[#c4b5fd]'
                        }`}
                        aria-pressed={botDifficulty === d.id}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xl">{d.icon}</span>
                          <span className={`w-4 h-4 rounded-full border-2 ${botDifficulty === d.id ? 'border-[#6d28d9] bg-[#6d28d9]' : 'border-[#d8cfe6]'}`} />
                        </div>
                        <div className="text-sm font-extrabold text-[#2b1b4f] mt-1">{d.label}</div>
                        <div className="text-[10px] font-bold text-[#857b98] leading-snug mt-0.5">{d.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="surface p-4 space-y-3">
                    <div className="text-sm font-extrabold text-[#2b1b4f]">حجم البطاقات</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        ['small', 'صغير', '20'],
                        ['medium', 'متوسط', '40'],
                        ['large', 'كبير', '60'],
                      ] as Array<[DeckSizeOption, string, string]>).map(([id, label, count]) => (
                        <button
                          key={id}
                          type="button"
                          disabled={mode === 'blitz'}
                          onClick={() => setDeckSize(id)}
                          className={`rounded-xl border-2 py-2 text-center transition-all ${mode === 'blitz' ? 'opacity-50' : ''} ${
                            (mode === 'blitz' ? id === 'small' : deckSize === id) ? 'border-[#0ea5a5] bg-[#ecfdfa] text-[#0b8484]' : 'border-[#e9dff5] bg-white text-[#6e6483]'
                          }`}
                        >
                          <span className="block text-xs font-extrabold">{label}</span>
                          <span className="block text-[10px] font-bold">{count} بطاقة</span>
                        </button>
                      ))}
                    </div>
                    <div className="text-sm font-extrabold text-[#2b1b4f] pt-1">مدة الدور</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([0, 15, 30, 45] as number[]).map((sec) => {
                        const effective = mode === 'blitz' ? 15 : sec;
                        const selected = mode === 'blitz' ? sec === 15 : turnSeconds === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            disabled={mode === 'blitz'}
                            onClick={() => setTurnSeconds(sec)}
                            className={`rounded-xl border-2 py-2 text-xs font-extrabold transition-all ${
                              selected ? 'border-[#0ea5a5] bg-[#ecfdfa] text-[#0b8484]' : 'border-[#e9dff5] bg-white text-[#6e6483]'
                            }`}
                          >
                            {effective === 0 ? 'بلا حد' : `${effective} ث`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="surface p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#2b1b4f]">
                      ميزات خاصة <span className="text-[10px] font-bold text-[#857b98]">(اختيارية)</span>
                    </div>
                    {[
                      { key: 'tickingBomb' as const, title: 'القنبلة الموقوتة', desc: 'تظهر بعد كل 3 مطابقات؛ انفجارها -2 نقطة', icon: <Bomb size={16} className="text-[#dc2626]" /> },
                      { key: 'fogOfWar' as const, title: 'ضباب الذاكرة', desc: 'احفظ الكروت 5 ثوانٍ ثم تنقلب؛ الخطأ يُفقد الدور', icon: <CloudFog size={16} className="text-[#6d28d9]" /> },
                      { key: 'suddenDeathDuel' as const, title: 'المبارزة الخاطفة', desc: 'بعد مطابقتين: حدّد نوع الكلمة لكسب +2', icon: <Zap size={16} className="text-[#d97706]" /> },
                    ].map((f) => (
                      <div key={f.key} className="flex items-center justify-between gap-3 rounded-2xl bg-[#faf7ff] border border-[#eee5f8] px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0">{f.icon}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#2b1b4f]">{f.title}</div>
                            <div className="text-[10px] font-bold text-[#857b98] leading-snug">{f.desc}</div>
                          </div>
                        </div>
                        <Toggle
                          checked={!!specialFeatures[f.key]}
                          onChange={(v) => setSpecialFeatures((prev) => ({ ...prev, [f.key]: v }))}
                          label={f.title}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button type="button" className="btn btn-primary btn-lg flex-1" onClick={() => startBotGame()}>
                    <Bot size={19} />
                    ابدأ المباراة
                  </button>
                  <button type="button" className="btn btn-soft" onClick={handleClose}>إلغاء</button>
                </div>
                <p className="text-[10px] font-bold text-[#857b98] text-center flex items-center justify-center gap-1">
                  <ShieldAlert size={12} /> كل حركة يتحقق منها الخادم؛ البوت يلعب بالقواعد نفسها ولا يعدّل الحالة مباشرة.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
