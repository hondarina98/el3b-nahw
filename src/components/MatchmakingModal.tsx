/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { GameMode, UserProfile, BotDifficulty, DeckSizeOption, SpecialFeaturesConfig } from '../game/types';
import { soundManager } from '../utils/sound';
import { createCustomRoom, cancelCustomRoom } from '../utils/auth';
import {
  createOnlineRoom,
  joinOnlineRoom,
  cancelOnlineRoom,
  subscribeToOnlineRoom,
  startOnlineMatchmaking,
  cancelOnlineMatchmaking,
} from '../services/multiplayer';

interface MatchmakingModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  onStartGame: (
    mode: GameMode,
    opponent: { name: string; avatar: string; customAvatarUrl?: string; level: number; isBot: boolean },
    turnTimeSeconds: number, // 0 = unlimited
    options?: {
      deckSize?: DeckSizeOption;
      botDifficulty?: BotDifficulty;
      specialFeatures?: SpecialFeaturesConfig;
      onlineRoomCode?: string;
      onlineRole?: 'host' | 'guest';
      onlineInitialData?: any;
    }
  ) => void;
}

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onStartGame,
}) => {
  // Views: 'modes' | 'bot_config' | 'searching' | 'no_players' | 'create_room' | 'join_room'
  const [view, setView] = useState<'modes' | 'bot_config' | 'searching' | 'no_players' | 'create_room' | 'join_room'>('modes');
  const [selectedTurnTime, setSelectedTurnTime] = useState<number>(30); // in seconds
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [deckSize, setDeckSize] = useState<DeckSizeOption>('large'); // default 60 cards
  const [specialFeatures, setSpecialFeatures] = useState<SpecialFeaturesConfig>({
    tickingBomb: false,
    fogOfWar: false,
    suddenDeathDuel: false,
  });

  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [generatedRoomCode, setGeneratedRoomCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [searchTimer, setSearchTimer] = useState<number>(0);

  // Level 7 Requirement check for playing against real players (with Admin bypass)
  const isOnlineUnlocked = !!userProfile.isAdmin || userProfile.level >= 7;
  const [levelLockNotice, setLevelLockNotice] = useState<string | null>(null);

  // 5-minute countdown for room waiting & cancel confirmation
  const [roomRemainingSeconds, setRoomRemainingSeconds] = useState<number>(300);
  const [showCancelRoomConfirm, setShowCancelRoomConfirm] = useState<boolean>(false);
  const [isPendingModalClose, setIsPendingModalClose] = useState<boolean>(false);

  // Requirement: Exiting via (X) and re-entering "العب الآن" MUST reset state to initial 'modes' view!
  useEffect(() => {
    if (isOpen) {
      setView('modes');
      setRoomError(null);
      setRoomCodeInput('');
      setShowCancelRoomConfirm(false);
      setIsPendingModalClose(false);
      setLevelLockNotice(null);
    }
  }, [isOpen]);

  const handleCloseModal = () => {
    setView('modes');
    setRoomError(null);
    onClose();
  };

  const handleAttemptClose = (isModalExit: boolean) => {
    if (view === 'create_room' && generatedRoomCode) {
      setIsPendingModalClose(isModalExit);
      setShowCancelRoomConfirm(true);
    } else {
      handleCloseModal();
    }
  };

  const handleConfirmCancelRoom = () => {
    if (generatedRoomCode) {
      cancelOnlineRoom(generatedRoomCode, 'قام المضيف بإلغاء الغرفة.');
      cancelCustomRoom(generatedRoomCode);
      setGeneratedRoomCode(null);
    }
    setShowCancelRoomConfirm(false);
    soundManager.playCardSelect();
    if (isPendingModalClose) {
      setIsPendingModalClose(false);
      handleCloseModal();
    } else {
      setView('modes');
    }
  };

  const handleDismissCancelRoom = () => {
    setShowCancelRoomConfirm(false);
    setIsPendingModalClose(false);
    soundManager.playCardSelect();
  };

  // 5-minute (300 seconds) expiration timer for waiting room
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (view === 'create_room' && generatedRoomCode) {
      interval = setInterval(() => {
        setRoomRemainingSeconds((prev) => {
          if (prev <= 1) {
            cancelOnlineRoom(generatedRoomCode, 'انتهت صلاحية رمز الغرفة لمرور مهلة 5 دقائق في الانتظار.');
            cancelCustomRoom(generatedRoomCode);
            setGeneratedRoomCode(null);
            soundManager.playMatchError();
            setRoomError('انتهت صلاحية رمز الغرفة لمرور مهلة 5 دقائق في الانتظار. يرجى إنشاء غرفة جديدة.');
            setView('modes');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [view, generatedRoomCode]);

  // Real-time Firestore listener for Host: immediately enter game as soon as guest joins!
  useEffect(() => {
    if (view !== 'create_room' || !generatedRoomCode) return;

    const unsubscribe = subscribeToOnlineRoom(generatedRoomCode, (roomData) => {
      if (!roomData) return;

      if (roomData.status === 'playing' && roomData.guest) {
        soundManager.playMatchSuccess();
        onStartGame(
          'multiplayer',
          {
            name: roomData.guest.name,
            avatar: roomData.guest.avatar,
            level: roomData.guest.level,
            isBot: false,
          },
          30,
          {
            deckSize: 'large',
            specialFeatures: {
              tickingBomb: true,
              fogOfWar: false,
              suddenDeathDuel: true,
            },
            onlineRoomCode: generatedRoomCode,
            onlineRole: 'host',
            onlineInitialData: roomData,
          }
        );
      }
    });

    return () => unsubscribe();
  }, [view, generatedRoomCode]);

  // Real Online Matchmaking Search (1v1 Live Queue)
  useEffect(() => {
    let timerInterval: NodeJS.Timeout;
    let isCancelled = false;
    let cleanupFn: (() => void) | null = null;

    if (view === 'searching') {
      setSearchTimer(0);
      timerInterval = setInterval(() => {
        setSearchTimer((prev) => prev + 1);
      }, 1000);

      startOnlineMatchmaking(
        userProfile,
        (roomData, role) => {
          if (isCancelled) return;
          soundManager.playMatchSuccess();
          const oppData = role === 'host' ? roomData.guest! : roomData.host;
          onStartGame(
            'multiplayer',
            {
              name: oppData.name,
              avatar: oppData.avatar,
              level: oppData.level,
              isBot: false,
            },
            30,
            {
              deckSize: 'large',
              specialFeatures: {
                tickingBomb: true,
                fogOfWar: false,
                suddenDeathDuel: true,
              },
              onlineRoomCode: roomData.code,
              onlineRole: role,
              onlineInitialData: roomData,
            }
          );
        },
        (errMsg) => {
          if (isCancelled) return;
          soundManager.playMatchError();
          setRoomError(errMsg);
          setView('modes');
        }
      ).then((unsub) => {
        if (!isCancelled) {
          cleanupFn = unsub;
        } else {
          unsub();
        }
      });
    }

    return () => {
      isCancelled = true;
      if (timerInterval) clearInterval(timerInterval);
      if (cleanupFn) cleanupFn();
      cancelOnlineMatchmaking(userProfile.id);
    };
  }, [view]);

  if (!isOpen) return null;

  const handleStartBotFlow = () => {
    soundManager.playCardSelect();
    setView('bot_config');
  };

  const handleConfirmBotStart = () => {
    soundManager.playCardDraw();
    const botNames: Record<BotDifficulty, string> = {
      easy: 'سيبويه الصغير (سهل)',
      medium: 'المعلم النحوي الذكي (متوسط)',
      hard: 'فارس الضاد المخضرم (صعب)',
      legendary: 'إمام النحاة الأسطوري (أسطوري)',
    };
    const botAvatars: Record<BotDifficulty, string> = {
      easy: '🌱',
      medium: '🦉',
      hard: '🦁',
      legendary: '👑',
    };

    onStartGame(
      'bot',
      {
        name: botNames[botDifficulty],
        avatar: botAvatars[botDifficulty],
        level: botDifficulty === 'legendary' ? 20 : botDifficulty === 'hard' ? 12 : botDifficulty === 'medium' ? 6 : 2,
        isBot: true,
      },
      selectedTurnTime,
      {
        deckSize,
        botDifficulty,
        specialFeatures,
      }
    );
  };

  const handleStartRandomSearch = () => {
    if (!isOnlineUnlocked) {
      soundManager.playMatchError();
      setLevelLockNotice(`🔒 طور اللعب ضد مستخدمين حقيقيين يفتح بعد الوصول إلى المستوى 7! (مستواك الحالي: ${userProfile.level}). العب ضد الروبوت لكسب نقاط الخبرة (XP) والارتقاء.`);
      return;
    }
    soundManager.playCardSelect();
    setView('searching');
  };

  const handleCancelSearch = () => {
    cancelOnlineMatchmaking(userProfile.id);
    soundManager.playCardSelect();
    setView('modes');
  };

  const handleCreateRoomClick = async () => {
    if (!isOnlineUnlocked) {
      soundManager.playMatchError();
      setLevelLockNotice(`🔒 إنشاء الغرف الخاصة للعب الأونلاين يتطلب الوصول إلى المستوى 7! (مستواك الحالي: ${userProfile.level}). العب ضد الروبوت لكسب نقاط الخبرة.`);
      return;
    }
    soundManager.playCardSelect();
    setRoomError(null);
    const res = await createOnlineRoom(userProfile);
    if (res.success && res.roomCode) {
      setGeneratedRoomCode(res.roomCode);
      setRoomRemainingSeconds(300);
      setView('create_room');
    } else {
      soundManager.playMatchError();
      setRoomError(res.error || 'تعذر إنشاء الغرفة في السيرفر. تحقق من اتصال الإنترنت.');
    }
  };

  const handleOpenJoinRoom = () => {
    if (!isOnlineUnlocked) {
      soundManager.playMatchError();
      setLevelLockNotice(`🔒 الانضمام إلى غرف الأونلاين يتطلب الوصول إلى المستوى 7! (مستواك الحالي: ${userProfile.level}). العب ضد الروبوت للارتقاء بمستواك.`);
      return;
    }
    soundManager.playCardSelect();
    setRoomError(null);
    setView('join_room');
  };

  const handleCopyCode = () => {
    if (generatedRoomCode) {
      navigator.clipboard.writeText(generatedRoomCode);
      setCopiedCode(true);
      soundManager.playCardSelect();
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleJoinRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomError(null);

    const res = await joinOnlineRoom(roomCodeInput, userProfile);
    if (res.success && res.roomData) {
      soundManager.playMatchSuccess();
      onStartGame(
        'multiplayer',
        {
          name: res.roomData.host.name,
          avatar: res.roomData.host.avatar,
          level: res.roomData.host.level,
          isBot: false,
        },
        30,
        {
          deckSize: 'large',
          specialFeatures: {
            tickingBomb: true,
            fogOfWar: false,
            suddenDeathDuel: true,
          },
          onlineRoomCode: res.roomData.code,
          onlineRole: 'guest',
          onlineInitialData: res.roomData,
        }
      );
    } else {
      soundManager.playMatchError();
      setRoomError(res.error || 'رمز الغرفة غير صحيح أو أن الغرفة غير موجودة حالياً.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-lg bg-slate-900 border-2 border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-800 via-indigo-800 to-purple-900 p-4 sm:p-5 text-white flex items-center justify-between border-b border-purple-500/30 shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl">⚔️</span>
            <div>
              <h3 className="text-lg sm:text-xl font-black">طور اللعب والمباريات</h3>
              <p className="text-xs text-purple-200">اختر نوع المباراة ومستوى التحدي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleAttemptClose(true)}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content based on view */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* 1. MAIN MODES LIST */}
          {view === 'modes' && (
            <div className="space-y-3">
              {/* Level Lock Notice Banner */}
              {levelLockNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-3 rounded-2xl bg-amber-950/80 border-2 border-amber-500/70 text-amber-200 text-xs font-bold flex items-center justify-between shadow-lg"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">⚠️</span>
                    <span>{levelLockNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLevelLockNotice(null)}
                    className="text-amber-400 hover:text-white px-2 py-0.5 font-black text-sm cursor-pointer"
                  >
                    ✕
                  </button>
                </motion.div>
              )}

              {/* Option 1: Bot Match (Always available) */}
              <button
                type="button"
                onClick={handleStartBotFlow}
                className="w-full p-4 rounded-2xl bg-gradient-to-r from-purple-900/60 to-indigo-900/40 hover:from-purple-800/80 hover:to-indigo-800/60 border-2 border-purple-500/50 text-right flex items-center justify-between cursor-pointer transition-all shadow-md group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-purple-600/30 border border-purple-400 flex items-center justify-center text-3xl group-hover:scale-105 transition-transform">
                    🤖
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white text-base">مباراة ضد الروبوت الذكي</span>
                      <span className="text-[10px] bg-purple-500/30 text-purple-200 border border-purple-400/40 px-2 py-0.5 rounded-full font-bold">
                        4 مستويات
                      </span>
                    </div>
                    <span className="text-xs text-slate-300 block mt-0.5">
                      سهل، متوسط، صعب، أسطوري • العب واكسب نقاط XP لرفع مستواك
                    </span>
                  </div>
                </div>
                <span className="text-purple-400 text-xl font-bold group-hover:translate-x-[-4px] transition-transform">
                  ←
                </span>
              </button>

              {/* Option 2: 1v1 Online Matchmaking (Locked until Level 7) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={handleStartRandomSearch}
                  className={`w-full p-4 rounded-2xl border-2 text-right flex items-center justify-between transition-all shadow-md group cursor-pointer ${
                    isOnlineUnlocked
                      ? 'bg-gradient-to-r from-cyan-950/70 to-blue-950/60 hover:from-cyan-900/70 hover:to-blue-900/70 border-cyan-500/50'
                      : 'bg-slate-950/80 border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-3xl transition-transform ${
                      isOnlineUnlocked ? 'bg-cyan-600/30 border border-cyan-400 group-hover:scale-105' : 'bg-slate-800 border border-slate-700 text-slate-500'
                    }`}>
                      {isOnlineUnlocked ? '🌐' : '🔒'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-black text-base ${isOnlineUnlocked ? 'text-white' : 'text-slate-400'}`}>
                          اللعب ضد مستخدمين حقيقيين
                        </span>
                        {isOnlineUnlocked ? (
                          <span className="text-[10px] bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 px-2.5 py-0.5 rounded-full font-bold">
                            مفتوح ✓
                          </span>
                        ) : (
                          <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full font-bold">
                            🔒 يتطلب المستوى 7
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 block mt-0.5">
                        {isOnlineUnlocked
                          ? 'بحث أونلاين حي عبر السيرفر ضد لاعبين حقيقيين'
                          : `مستواك الحالي: ${userProfile.level} • العب ضد الروبوت واكسب نقاط XP لفتح الأونلاين عند المستوى 7`}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xl font-bold ${isOnlineUnlocked ? 'text-cyan-400 group-hover:translate-x-[-4px]' : 'text-slate-600'}`}>
                    {isOnlineUnlocked ? '←' : '🔒'}
                  </span>
                </button>
              </div>

              {/* Option 3: Create Custom Room & Join Room (Locked until Level 7) */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleCreateRoomClick}
                  className={`p-3.5 rounded-2xl border text-right flex flex-col justify-between transition-all cursor-pointer ${
                    isOnlineUnlocked
                      ? 'bg-slate-800/90 hover:bg-slate-700/90 border-slate-700'
                      : 'bg-slate-950/70 border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-2xl">{isOnlineUnlocked ? '🏠' : '🔒'}</span>
                    {!isOnlineUnlocked && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-md font-bold">
                        المستوى 7
                      </span>
                    )}
                  </div>
                  <div>
                    <span className={`font-black text-sm block ${isOnlineUnlocked ? 'text-white' : 'text-slate-400'}`}>
                      إنشاء غرفة خاصة
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isOnlineUnlocked ? 'شارك الرمز مع صديقك' : 'مغلق حتى المستوى 7'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleOpenJoinRoom}
                  className={`p-3.5 rounded-2xl border text-right flex flex-col justify-between transition-all cursor-pointer ${
                    isOnlineUnlocked
                      ? 'bg-slate-800/90 hover:bg-slate-700/90 border-slate-700'
                      : 'bg-slate-950/70 border-slate-800 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-2xl">{isOnlineUnlocked ? '🔑' : '🔒'}</span>
                    {!isOnlineUnlocked && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-md font-bold">
                        المستوى 7
                      </span>
                    )}
                  </div>
                  <div>
                    <span className={`font-black text-sm block ${isOnlineUnlocked ? 'text-white' : 'text-slate-400'}`}>
                      الانضمام برمز
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isOnlineUnlocked ? 'ادخل لغرفة أعدها صديقك' : 'مغلق حتى المستوى 7'}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* 2. BOT MATCH CONFIGURATION */}
          {view === 'bot_config' && (
            <div className="space-y-4">
              {/* Bot Difficulty Selection */}
              <div>
                <label className="text-xs font-black text-amber-300 block mb-1.5">
                  🤖 مستوى ذكاء الروبوت (Bot Difficulty):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'easy' as const, label: 'سهل 🌱', desc: 'يرتكب أخطاء ويتأخر' },
                    { id: 'medium' as const, label: 'متوسط 🦉', desc: 'لعب طبيعي متوازن' },
                    { id: 'hard' as const, label: 'صعب 🦁', desc: 'سريع ويوفر الجواكر' },
                    { id: 'legendary' as const, label: 'أسطوري 👑', desc: 'خارق وسريع جداً' },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => {
                        soundManager.playCardSelect();
                        setBotDifficulty(lvl.id);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        botDifficulty === lvl.id
                          ? 'bg-purple-600/40 border-purple-400 ring-2 ring-purple-400/50 text-white font-black'
                          : 'bg-slate-800/70 border-slate-700 hover:border-slate-500 text-slate-300'
                      }`}
                    >
                      <span className="block text-xs font-black">{lvl.label}</span>
                      <span className="block text-[9px] text-slate-400 mt-0.5">{lvl.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Deck Size Selection */}
              <div>
                <label className="text-xs font-black text-cyan-300 block mb-1.5">
                  📦 حجم بنك الكروت (Deck Size):
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'small' as const, label: 'قليل', count: '20 كارت', icon: '🔹' },
                    { id: 'medium' as const, label: 'متوسط', count: '40 كارت', icon: '🔷' },
                    { id: 'large' as const, label: 'كثير', count: '60 كارت', icon: '💎' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundManager.playCardSelect();
                        setDeckSize(opt.id);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        deckSize === opt.id
                          ? 'bg-cyan-600/30 border-cyan-400 ring-2 ring-cyan-400/50 text-white font-black'
                          : 'bg-slate-800/70 border-slate-700 hover:border-slate-500 text-slate-300'
                      }`}
                    >
                      <span className="text-sm block">{opt.icon}</span>
                      <span className="block text-xs font-black">{opt.label}</span>
                      <span className="block text-[10px] text-cyan-300 font-bold">{opt.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Turn Timer Selection */}
              <div>
                <label className="text-xs font-black text-slate-300 block mb-1.5">
                  ⏱️ وقت الدور لكل لاعب:
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { sec: 15, label: '15 ث' },
                    { sec: 30, label: '30 ث' },
                    { sec: 60, label: '60 ث' },
                    { sec: 0, label: 'مفتوح' },
                  ].map((item) => (
                    <button
                      key={item.sec}
                      type="button"
                      onClick={() => setSelectedTurnTime(item.sec)}
                      className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                        selectedTurnTime === item.sec
                          ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200 font-black'
                          : 'bg-slate-800/70 border-slate-700 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Special Features */}
              <div>
                <label className="text-xs font-black text-amber-300 block mb-1.5">
                  ✨ الميزات الخاصة (تحديات إضافية):
                </label>
                <div className="space-y-2">
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">💣</span>
                      <div className="text-right">
                        <span className="text-xs font-bold text-white block">القنبلة النحوية الموقوتة</span>
                        <span className="text-[10px] text-slate-400">10 ثوانٍ للحل أو التمرير أو انفجار -2 نقطة</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={specialFeatures.tickingBomb}
                      onChange={(e) =>
                        setSpecialFeatures((prev) => ({ ...prev, tickingBomb: e.target.checked }))
                      }
                      className="w-4 h-4 text-purple-600 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🌫️</span>
                      <div className="text-right">
                        <span className="text-xs font-bold text-white block">ضباب الذاكرة المخفي</span>
                        <span className="text-[10px] text-slate-400">كشف 5 ثوانٍ ثم تنقلب الكروت للمطابقة من الذاكرة</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={specialFeatures.fogOfWar}
                      onChange={(e) =>
                        setSpecialFeatures((prev) => ({ ...prev, fogOfWar: e.target.checked }))
                      }
                      className="w-4 h-4 text-purple-600 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">⚡</span>
                      <div className="text-right">
                        <span className="text-xs font-bold text-white block">المبارزة الخاطفة</span>
                        <span className="text-[10px] text-slate-400">سباق سرعة على كارت بالمنتصف لسرقة كارتين</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={specialFeatures.suddenDeathDuel}
                      onChange={(e) =>
                        setSpecialFeatures((prev) => ({ ...prev, suddenDeathDuel: e.target.checked }))
                      }
                      className="w-4 h-4 text-purple-600 rounded cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Start & Back Buttons */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleConfirmBotStart}
                  className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/30 cursor-pointer"
                >
                  بدء المباراة الآن 🚀
                </button>
                <button
                  type="button"
                  onClick={() => setView('modes')}
                  className="px-4 py-3.5 rounded-2xl bg-slate-800 text-slate-300 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  رجوع
                </button>
              </div>
            </div>
          )}

          {/* 3. SEARCHING OVERLAY */}
          {view === 'searching' && (
            <div className="p-8 text-center space-y-6">
              <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-cyan-500/30 border-t-cyan-400 animate-spin" />
                <span className="text-5xl">{userProfile.avatar}</span>
              </div>
              <div>
                <h4 className="text-lg font-black text-white">جاري البحث عن لاعبين حقيقيين...</h4>
                <p className="text-xs text-cyan-300 mt-1">
                  البحث في الغرف المفتوحة • الوقت: {searchTimer} ثوانٍ
                </p>
              </div>
              <button
                type="button"
                onClick={handleCancelSearch}
                className="py-2.5 px-6 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer"
              >
                إلغاء البحث
              </button>
            </div>
          )}

          {/* 4. NO REAL PLAYERS FOUND NOTICE */}
          {view === 'no_players' && (
            <div className="p-6 text-center space-y-5">
              <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-4xl mx-auto shadow-inner">
                👥
              </div>
              <div>
                <h4 className="text-lg font-black text-white">لا يوجد لاعبون في الوقت الحالي</h4>
                <p className="text-xs text-amber-200 mt-1">
                  حاول ثانية في وقت لاحق، أو يمكنك اللعب فوراً ضد الروبوت بمستوياته الأربعة أو إنشاء غرفة خاصة لمنافسة أصدقائك.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => setView('bot_config')}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-sm shadow cursor-pointer transition-all"
                >
                  العب ضد الروبوت الذكي الآن 🤖
                </button>
                <button
                  type="button"
                  onClick={() => setView('modes')}
                  className="w-full py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700 cursor-pointer"
                >
                  العودة للقائمة الرئيسية
                </button>
              </div>
            </div>
          )}

          {/* 5. CREATE ROOM */}
          {view === 'create_room' && generatedRoomCode && (
            <div className="p-5 text-center space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/20 border border-purple-400 flex items-center justify-center text-3xl mx-auto">
                🏠
              </div>
              <div>
                <h4 className="text-base font-black text-white">تم إنشاء الغرفة بنجاح!</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  شارك رمز الغرفة التالي مع صديقك ليتمكن من الانضمام إليك:
                </p>
              </div>

              {/* Room Code Big Display */}
              <div className="bg-slate-950 p-4 rounded-2xl border-2 border-purple-500/60 flex items-center justify-between">
                <span className="text-3xl font-mono font-black text-amber-400 tracking-widest mx-auto">
                  {generatedRoomCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow"
                >
                  {copiedCode ? 'تم النسخ ✓' : 'نسخ الرمز'}
                </button>
              </div>

              {/* 5-minute Countdown & Status Indicator */}
              <div className="bg-slate-950 p-3 rounded-2xl border border-purple-500/40 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-purple-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse" />
                  <span>في انتظار انضمام اللاعب الآخر...</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono font-black text-amber-300 bg-purple-900/40 px-2.5 py-1 rounded-xl border border-purple-500/40" title="ينتهي الرمز تلقائياً بعد 5 دقائق">
                  <span>⏳</span>
                  <span>
                    {Math.floor(roomRemainingSeconds / 60)}:
                    {(roomRemainingSeconds % 60).toString().padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleAttemptClose(false)}
                  className="w-full py-3.5 rounded-2xl bg-red-950/70 hover:bg-red-900 border border-red-500/50 text-red-200 text-xs sm:text-sm font-black cursor-pointer transition-all flex items-center justify-center gap-2"
                >
                  <span>✕</span>
                  <span>إلغاء الغرفة والعودة</span>
                </button>
              </div>
            </div>
          )}

          {/* 6. JOIN ROOM */}
          {view === 'join_room' && (
            <form onSubmit={handleJoinRoomSubmit} className="space-y-4">
              <div className="text-right">
                <h4 className="text-base font-black text-white">الانضمام إلى غرفة برمز:</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  أدخل رمز الغرفة المكون من 4 أرقام الذي شاركه معك صديقك:
                </p>
              </div>

              {roomError && (
                <div className="p-3 bg-red-950/70 border border-red-500/60 rounded-xl text-xs text-red-200 font-bold flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{roomError}</span>
                </div>
              )}

              <div>
                <input
                  type="text"
                  maxLength={4}
                  required
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="مثال: 4892"
                  className="w-full bg-slate-950 border-2 border-slate-700 rounded-2xl py-3 text-center text-2xl font-mono font-black text-amber-400 tracking-widest focus:border-purple-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={roomCodeInput.length < 4}
                  className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 disabled:opacity-50 text-white font-black text-sm shadow cursor-pointer transition-all"
                >
                  انضمام للغرفة ✓
                </button>
                <button
                  type="button"
                  onClick={() => setView('modes')}
                  className="px-4 py-3.5 rounded-2xl bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  رجوع
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Cancel Room Confirmation Dialog */}
        {showCancelRoomConfirm && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-sm bg-slate-900 border-2 border-red-500/60 rounded-3xl p-5 text-center shadow-2xl space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-red-600/20 border border-red-500 text-red-400 flex items-center justify-center text-2xl mx-auto">
                ⚠️
              </div>
              <div>
                <h4 className="font-black text-white text-base">هل تريد إلغاء الغرفة؟</h4>
                <p className="text-xs text-slate-300 mt-1">
                  سيتم إنهاء وحذف رمز الغرفة ({generatedRoomCode}) فوراً حتى وإن لم تنتهِ مدة الـ 5 دقائق.
                </p>
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmCancelRoom}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs cursor-pointer shadow transition-all"
                >
                  نعم، إلغاء الغرفة
                </button>
                <button
                  type="button"
                  onClick={handleDismissCancelRoom}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer transition-all border border-slate-700"
                >
                  لا، متابعة الانتظار
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
