/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Server-authoritative game board. Every move (match, draw, bomb pass, duel
 * answer, timeout) is validated by the shared engine on the server; this
 * component renders the viewer-centric snapshot and sends idempotent moves.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Settings,
  LogOut,
  Clock,
  Bomb,
  Zap,
  Sparkles,
  ChevronLeft,
  RefreshCw,
  Hourglass,
  Volume2,
  ShieldQuestion,
  Pause,
  Play,
} from 'lucide-react';
import {
  MatchSnapshot,
  MatchRewardSummary,
  MatchMovePayload,
  Player,
  MatchMistake,
  UserProfile,
  GameSettings,
  GameMode,
  BotDifficulty,
  DeckSizeOption,
  SpecialFeaturesConfig,
  GrammarCategory,
  GameMatchSummary,
  WordCard,
} from '../game/types';
import { shapeForCategory, categoryLabel } from '../game/helpers';
import { WordCardView, ShapeCardView, CardBackView, ShapeGlyph, CardBankDeckView } from './CardViews';
import { ParticleExplosion, ParticleEffectEvent, FlyingCardEvent } from './ParticleExplosion';
import { BrandLogo, Spinner } from './ui/Primitives';
import { soundManager } from '../utils/sound';
import { triggerHaptic } from '../utils/haptics';
import { apiRequest, ApiError, makeMoveId } from '../api/client';
import { getOnlineRoomState, forfeitOnlineMatch } from '../services/multiplayer';

interface GameBoardProps {
  mode: GameMode;
  userProfile: UserProfile;
  settings: GameSettings;
  opponentInfo?: {
    name: string;
    avatar: string;
    customAvatarUrl?: string;
    level: number;
    isBot: boolean;
  };
  turnDurationSeconds?: number;
  deckSize?: DeckSizeOption;
  botDifficulty?: BotDifficulty;
  specialFeatures?: SpecialFeaturesConfig;
  focusCategory?: GrammarCategory | null;
  onlineRoomCode?: string;
  onlineRole?: 'host' | 'guest';
  onlineInitialState?: MatchSnapshot | null;
  onGameEnd: (result: {
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
    summary?: GameMatchSummary;
    rewards?: MatchRewardSummary | null;
  }) => void;
  onExitGame: () => void;
  onOpenSettings: () => void;
  onProfileUpdated?: (user: UserProfile) => void;
}

interface ToastState {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

const FEATURE_LABEL: Record<string, string> = {
  bomb: '💣 القنبلة الموقوتة',
  fog: '🌫️ ضباب الذاكرة',
  duel: '⚡ المبارزة الخاطفة',
};

const MODE_LABEL: Record<string, string> = {
  tutorial: 'تدريب موجّه',
  bot: 'مباراة ضد البوت',
  blitz: 'مباراة خاطفة',
  expert: 'وضع الخبراء',
  multiplayer: 'أونلاين',
};

function fitLabelClass(text: string) {
  const len = [...text].length;
  if (len <= 8) return 'text-[clamp(13px,15cqw,32px)]';
  if (len <= 14) return 'text-[clamp(10px,11cqw,24px)]';
  if (len <= 24) return 'text-[clamp(8.5px,8.2cqw,18px)]';
  return 'text-[clamp(8px,6.8cqw,15px)]';
}

export const GameBoard: React.FC<GameBoardProps> = ({
  mode,
  userProfile,
  settings,
  opponentInfo = { name: 'المعلم النحوي الذكي', avatar: '🦉', level: 6, isBot: true },
  turnDurationSeconds = 30,
  deckSize = 'large',
  botDifficulty = 'medium',
  specialFeatures = { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false },
  focusCategory = null,
  onlineRoomCode,
  onlineRole,
  onlineInitialState,
  onGameEnd,
  onExitGame,
  onOpenSettings,
  onProfileUpdated,
}) => {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(onlineInitialState || null);
  const [matchId, setMatchId] = useState<string | null>(onlineInitialState?.id || null);
  const [startError, setStartError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(!onlineInitialState);
  const [pending, setPending] = useState(false);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [shakeSlot, setShakeSlot] = useState<number | null>(null);
  const [now, setNow] = useState<number>(Date.now());
  const [turnDeadline, setTurnDeadline] = useState<number>(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedAtRef = useRef<number>(0);
  const [particleEvents, setParticleEvents] = useState<ParticleEffectEvent[]>([]);
  const [flyingCards, setFlyingCards] = useState<FlyingCardEvent[]>([]);

  const clockOffsetRef = useRef<number>(0);
  const snapshotRef = useRef<MatchSnapshot | null>(snapshot);
  const lastEventVersionRef = useRef<number>(onlineInitialState?.version ?? -1);
  const finishHandledRef = useRef(false);
  const startedRef = useRef(false);
  const onGameEndRef = useRef(onGameEnd);
  const onExitRef = useRef(onExitGame);
  const onProfileUpdatedRef = useRef(onProfileUpdated);
  const opponentName = opponentInfo?.name || 'الخصم';
  const opponentAvatar = opponentInfo?.avatar || '🦉';
  const mySideInternal: 'player' | 'opponent' = onlineRole === 'guest' ? 'opponent' : 'player';
  const matchStartRef = useRef<number>(Date.now());
  const timeoutSentRef = useRef(false);
  const bombTickRef = useRef<string | null>(null);
  const pollBusyRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerAvatarRef = useRef<HTMLDivElement>(null);
  const opponentAvatarRef = useRef<HTMLDivElement>(null);

  onGameEndRef.current = onGameEnd;
  onExitRef.current = onExitGame;
  onProfileUpdatedRef.current = onProfileUpdated;

  const isTutorial = mode === 'tutorial' || !!snapshot?.cfg.tutorial;
  const opponentTitle = onlineRoomCode ? 'لاعب حقيقي' : opponentName;

  const showToast = useCallback((text: string, type: ToastState['type'] = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const id = Date.now() + Math.random();
    setToast({ id, text, type });
    toastTimerRef.current = setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const effectiveNow = now + clockOffsetRef.current;

  const triggerMergeEffect = useCallback(
    (shape: { color?: string; label?: string; shape?: string; bonusPoints?: number }, wordText: string, isMe: boolean, slotIndex?: number) => {
      if (settings.batterySaver || settings.reduceMotion) return;
      const target = isMe ? playerAvatarRef.current : opponentAvatarRef.current;
      const rect = target?.getBoundingClientRect();
      const startX = window.innerWidth / 2;
      const startY = window.innerHeight * 0.42;
      const targetX = rect ? rect.left + rect.width / 2 : startX;
      const targetY = rect ? rect.top + rect.height / 2 : isMe ? window.innerHeight - 60 : 60;
      const isJoker = shape.shape === 'king' || shape.shape === 'wazir';
      const evtId = `fx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      if (slotIndex !== undefined) {
        setShakeSlot(slotIndex);
        setTimeout(() => setShakeSlot(null), 60);
      }
      setParticleEvents((prev) => [
        ...prev,
        {
          id: evtId,
          x: startX,
          y: startY,
          color: shape.color || (isJoker ? '#EAB308' : '#6d28d9'),
          text: isJoker ? `${shape.label} +${shape.bonusPoints ?? 2}` : 'مطابقة صحيحة! +1',
          isJoker,
        },
      ]);
      setFlyingCards((prev) => [
        ...prev,
        {
          id: `fly_${evtId}`,
          startX,
          startY,
          targetX,
          targetY,
          label: wordText,
          color: shape.color || '#6d28d9',
        },
      ]);
      setTimeout(() => {
        setParticleEvents((prev) => prev.filter((e) => e.id !== evtId));
        setFlyingCards((prev) => prev.filter((c) => c.id !== `fly_${evtId}`));
      }, 1300);
    },
    [settings.batterySaver, settings.reduceMotion]
  );

  const finalizeClient = useCallback((state: MatchSnapshot, rewards: MatchRewardSummary | null | undefined) => {
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    if (rewards?.user) onProfileUpdatedRef.current?.(rewards.user);
    const correct = state.me.capturedCount;
    const wrong = state.mistakes.length;
    const accuracy = correct + wrong > 0 ? Math.round((correct / (correct + wrong)) * 100) : 100;
    const summary: GameMatchSummary = {
      matchDurationSeconds: Math.max(1, Math.round((Date.now() - matchStartRef.current) / 1000)),
      accuracyRate: accuracy,
      correctCount: correct,
      wrongCount: wrong,
      bestCombo: Math.max(1, correct),
      xpEarned: rewards?.earnedXP ?? 0,
      coinsEarned: rewards?.coinsEarned ?? 0,
    };
    const player: Player = {
      id: userProfile.id,
      name: userProfile.name || userProfile.username,
      avatar: userProfile.avatar,
      customAvatarUrl: userProfile.customAvatarUrl,
      isBot: false,
      hand: state.me.hand,
      capturedWords: state.me.capturedWords || [],
      jokersPlayed: [],
      score: state.me.score,
      level: userProfile.level,
      color: '#6d28d9',
    };
    const opponent: Player = {
      id: 'opponent_player',
      name: opponentName,
      avatar: opponentAvatar,
      customAvatarUrl: opponentInfo?.customAvatarUrl,
      isBot: !onlineRoomCode,
      hand: [],
      capturedWords: [],
      jokersPlayed: [],
      score: state.opponent.score,
      level: opponentInfo?.level || 1,
      color: '#0ea5a5',
    };
    setTimeout(() => {
      onGameEndRef.current({ player, opponent, earnedXP: rewards?.earnedXP ?? 0, mistakes: state.mistakes, summary, rewards: rewards || null });
    }, 900);
  }, [opponentAvatar, opponentInfo?.customAvatarUrl, opponentInfo?.level, opponentName, onlineRoomCode, userProfile]);

  const handleVersionEvents = useCallback(
    (prev: MatchSnapshot | null, next: MatchSnapshot) => {
      if (!prev) return;
      if (next.version === lastEventVersionRef.current) return;
      if (prev.version === next.version) return;
      lastEventVersionRef.current = next.version;
      const mySide = mySideInternal;
      const myMove =
        next.myLastMove && next.myLastMove.by === mySide && (next.myLastMove.timestamp || 0) > (prev.myLastMove?.timestamp || 0)
          ? next.myLastMove
          : null;
      const oppMove =
        next.opponentLastMove && next.opponentLastMove.by !== mySide && (next.opponentLastMove.timestamp || 0) > (prev.opponentLastMove?.timestamp || 0)
          ? next.opponentLastMove
          : null;

      if (myMove) {
        if (myMove.drawOnly) {
          showToast(`سحبت بطاقة: ${myMove.shapeLabel || 'شكل جديد'}`, 'info');
        } else if (myMove.shapeLabel) {
          if (myMove.isJoker) {
            soundManager.playJokerPower();
            triggerHaptic('success');
            const isKing = myMove.shape === 'king';
            showToast(
              isKing
                ? `👑 ${myMove.shapeLabel}: +2 نقطة! ${(next.me.hand.find((c) => c.shape === 'king')?.usesLeft ?? 0) > 0 ? 'تبقى لك استخدام أخير.' : 'استُهلكت البطاقة.'}`
                : `📜 ${myMove.shapeLabel}: +2 نقطة إضافية!`,
              'success'
            );
          } else {
            soundManager.playMatchSuccess();
            triggerHaptic('light');
            showToast('مطابقة صحيحة! +1 نقطة', 'success');
          }
          triggerMergeEffect(
            { label: myMove.shapeLabel, shape: myMove.shape, bonusPoints: myMove.bonusPoints },
            myMove.matchedWordText || '',
            true,
            myMove.slotIndex
          );
        }
      }

      if (oppMove) {
        if (oppMove.shapeLabel && !oppMove.drawOnly) {
          soundManager.playCardSelect();
          triggerMergeEffect(
            { label: oppMove.shapeLabel, shape: oppMove.shape, bonusPoints: oppMove.bonusPoints },
            oppMove.matchedWordText || '',
            false,
            oppMove.slotIndex
          );
          if (!myMove) showToast(`${opponentTitle} لعب ${oppMove.shapeLabel} مع «${oppMove.matchedWordText}»`, 'info');
        } else if (oppMove.drawOnly && !myMove) {
          showToast(`${opponentTitle} سحب بطاقة من البنك.`, 'info');
        }
      }
      const ev = next.lastEvent;
      if (ev) {
        switch (ev.type) {
          case 'bomb_spawned':
            showToast(`💣 ظهرت القنبلة الموقوتة بيد ${ev.holder === mySide ? 'أنت' : opponentTitle}!`, 'info');
            break;
          case 'bomb_exploded':
            soundManager.playMatchError();
            triggerHaptic('error');
            showToast('💥 انفجرت القنبلة النحوية! خسر صاحبها نقطتين (-2).', 'error');
            break;
          case 'bomb_passed':
            soundManager.playCardSelect();
            showToast('مرّرت القنبلة للخصم! أمامه 5 ثوانٍ فقط.', 'success');
            break;
          case 'duel_started':
            soundManager.playJokerPower();
            showToast('⚡ المبارزة الخاطفة! حدّد نوع الكلمة قبل الخصم.', 'info');
            break;
          case 'duel_resolved':
            if (ev.owner === mySide) {
              if (ev.correct) {
                soundManager.playVictoryFanfare();
                showToast('⚡ فزت بالمبارزة! +2 نقطة لك و-2 للخصم.', 'success');
              } else {
                soundManager.playMatchError();
                showToast('أخطأت في المبارزة! -2 نقطة لك و+2 للخصم.', 'error');
              }
            } else if (ev.correct) {
              showToast('⚡ كسب الخصم المبارزة الخاطفة (+2/-2).', 'error');
            } else {
              showToast('⚡ أخطأ الخصم في المبارزة! +2 نقطة لك.', 'success');
            }
            break;
          case 'new_round': {
            const feat = next.feature;
            if (feat === 'fog') showToast(`الجولة ${next.round}: ضباب الذاكرة! احفظ مواقع الكروت خلال 5 ثوانٍ.`, 'info');
            else if (feat === 'bomb') showToast(`الجولة ${next.round}: القنبلة الموقوتة تنتظر المطابقة الثالثة!`, 'info');
            else if (feat === 'duel') showToast(`الجولة ${next.round}: المبارزة الخاطفة بعد مطابقتين!`, 'info');
            else showToast(`الجولة ${next.round}: نزلت دفعة جديدة من 8 كروت.`, 'info');
            break;
          }
          case 'hand_refilled':
            showToast(ev.side === mySide ? 'أنهيت كروتك! سحبت 4 بطاقات جديدة.' : `${opponentTitle} سحب 4 بطاقات جديدة.`, 'info');
            break;
          case 'bot_mistake':
            if (!myMove) showToast(`${opponentTitle} أخطأ في تقدير نوع الكلمة.`, 'success');
            break;
          case 'timeout':
            showToast(ev.side === mySide ? 'انتهت مهلة دورك وانتقل الدور للخصم.' : `انتهت مهلة ${opponentTitle}.`, 'info');
            break;
          default:
            break;
        }
      }
    },
    [mySideInternal, opponentTitle, onlineRoomCode, showToast, triggerMergeEffect]
  );

  const applySnapshot = useCallback(
    (next: MatchSnapshot, rewards?: MatchRewardSummary | null) => {
      const prev = snapshotRef.current;
      const offset = next.serverNow - Date.now();
      if (Math.abs(offset) > 1500) clockOffsetRef.current = offset;
      snapshotRef.current = next;
      setSnapshot(next);
      if (!prev) {
        lastEventVersionRef.current = next.version;
      } else {
        handleVersionEvents(prev, next);
      }
      if (next.id) setMatchId(next.id);
      if (next.status === 'finished') {
        finalizeClient(next, rewards ?? null);
      }
    },
    [finalizeClient, handleVersionEvents]
  );

  /* ------------------------- Start match ------------------------- */

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    matchStartRef.current = Date.now();

    if (onlineRoomCode) {
      if (onlineInitialState) {
        clockOffsetRef.current = onlineInitialState.serverNow - Date.now();
        snapshotRef.current = onlineInitialState;
        lastEventVersionRef.current = onlineInitialState.version;
        setSnapshot(onlineInitialState);
        setMatchId(onlineInitialState.id);
      }
      setIsStarting(false);
      return;
    }

    (async () => {
      try {
        const res = await apiRequest<{ success: boolean; state: MatchSnapshot; user: UserProfile }>('/api/game/match', {
          method: 'POST',
          body: JSON.stringify({ mode, deckSize, botDifficulty, turnSeconds: turnDurationSeconds, specialFeatures, focusCategory }),
        });
        clockOffsetRef.current = res.state.serverNow - Date.now();
        snapshotRef.current = res.state;
        lastEventVersionRef.current = res.state.version;
        setSnapshot(res.state);
        setMatchId(res.state.id);
        if (res.user) onProfileUpdatedRef.current?.(res.user);
        soundManager.playCardDraw();
        setIsStarting(false);
      } catch (err) {
        setIsStarting(false);
        const msg = err instanceof ApiError ? err.message : 'تعذر بدء المباراة. تحقق من اتصالك وحاول مجدداً.';
        setStartError(msg);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineRoomCode]);

  /* ------------------------- Online polling ------------------------- */

  useEffect(() => {
    if (!onlineRoomCode) return;
    let cancelled = false;

    const poll = async () => {
      if (pollBusyRef.current || finishHandledRef.current) return;
      pollBusyRef.current = true;
      try {
        const res = await getOnlineRoomState(onlineRoomCode);
        if (cancelled) return;
        if (res.status === 'waiting') return;
        if (res.status === 'cancelled') {
          showToast(res.room?.cancelReason || 'تم إلغاء الغرفة.', 'error');
          setTimeout(() => onExitRef.current(), 1600);
          return;
        }
        if (res.state) applySnapshot(res.state, res.rewards ?? null);
        if (res.status === 'forfeited' && res.room?.forfeitBy === onlineRole) {
          showToast('تم تسجيل انسحابك من المباراة.', 'error');
        } else if (res.status === 'forfeited') {
          showToast('🏆 انسحب اللاعب الآخر! فُزت بالمباراة.', 'success');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          showToast(err.message, 'error');
          setTimeout(() => onExitRef.current(), 1500);
        }
      } finally {
        pollBusyRef.current = false;
      }
    };

    poll();
    const interval = setInterval(poll, 1200);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [onlineRoomCode, onlineRole, applySnapshot, showToast]);

  /* ------------------------- Moves ------------------------- */

  const sendMove = useCallback(
    async (
      move: Omit<MatchMovePayload, 'moveId'>,
      options: { silent?: boolean; silentError?: boolean } = {}
    ) => {
      const current = snapshotRef.current;
      const id = matchId || current?.id;
      if (!id) return;
      if (!options.silent) {
        if (pending) return;
        setPending(true);
      }
      try {
        const res = await apiRequest<{
          success: boolean;
          state: MatchSnapshot;
          mismatch?: boolean;
          fogPenalty?: boolean;
          rewards?: MatchRewardSummary | null;
        }>(`/api/game/match/${id}/move`, {
          method: 'POST',
          body: JSON.stringify({ ...move, moveId: makeMoveId() }),
        });
        applySnapshot(res.state, res.rewards ?? null);
        if (res.mismatch) {
          soundManager.playMatchError();
          triggerHaptic('error');
          if (res.fogPenalty) {
            showToast('خطأ في الضباب! انقلب الدور وكُشفت البطاقة لثانيتين.', 'error');
          } else {
            showToast('الشكل غير متطابق مع هذه الكلمة. راجع نوعها وحاول مجدداً.', 'error');
          }
          if (move.slotIndex !== undefined) {
            setShakeSlot(move.slotIndex);
            setTimeout(() => setShakeSlot(null), 500);
          }
        }
      } catch (err) {
        if (!options.silentError) {
          const msg = err instanceof ApiError ? err.message : 'تعذر تنفيذ الحركة. تحقق من الاتصال.';
          showToast(msg, 'error');
          soundManager.playMatchError();
        }
      } finally {
        if (!options.silent) setPending(false);
      }
    },
    [applySnapshot, matchId, pending, showToast]
  );

  /* ------------------------- Timers & effects ------------------------- */

  // Reset the local turn deadline whenever a new version/turn arrives.
  useEffect(() => {
    const duelActive = !!snapshot?.duel;
    if (!snapshot || snapshot.status !== 'playing' || snapshot.turn !== 'me' || snapshot.cfg.turnSeconds <= 0 || duelActive) {
      setTurnDeadline(0);
      timeoutSentRef.current = false;
      return;
    }
    setTurnDeadline(Date.now() + snapshot.cfg.turnSeconds * 1000 + 400);
    timeoutSentRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot?.version, snapshot?.turn, snapshot?.status, snapshot?.cfg.turnSeconds, snapshot?.duel?.active]);

  // Timeout -> ask the server to pass the turn.
  useEffect(() => {
    if (!snapshot || snapshot.status !== 'playing' || snapshot.turn !== 'me' || !turnDeadline || snapshot.duel || paused) return;
    if (Date.now() >= turnDeadline && !timeoutSentRef.current && !pending) {
      timeoutSentRef.current = true;
      sendMove({ type: 'timeout' }, { silent: true });
    }
  }, [now, turnDeadline, snapshot, pending, paused, sendMove]);

  const togglePause = () => {
    if (onlineRoomCode) return;
    if (!paused) {
      if (snapshot?.bomb || snapshot?.duel) {
        showToast('لا يمكن إيقاف المباراة مؤقتاً أثناء القنبلة أو المبارزة.', 'info');
        return;
      }
      pausedAtRef.current = Date.now();
      setPaused(true);
      soundManager.playCardSelect();
    } else {
      const elapsed = Date.now() - pausedAtRef.current;
      pausedAtRef.current = 0;
      setTurnDeadline((d) => (d > 0 ? d + elapsed : d));
      setPaused(false);
      soundManager.playCardSelect();
    }
  };

  // Ticking bomb: when the server-side deadline passes, ask the server to resolve it.
  useEffect(() => {
    const bomb = snapshot?.bomb;
    if (!bomb || snapshot?.status !== 'playing') return;
    if (effectiveNow >= bomb.expiresAt) {
      const key = `${matchId}:${bomb.expiresAt}`;
      if (bombTickRef.current !== key) {
        bombTickRef.current = key;
        sendMove({ type: 'tick' }, { silent: true, silentError: true });
      }
    }
  }, [effectiveNow, snapshot?.bomb, snapshot?.status, matchId, sendMove]);

  // Clear selection when hand changes / turn ends.
  useEffect(() => {
    if (!selectedShapeId) return;
    const stillInHand = snapshot?.me.hand.some((c) => c.id === selectedShapeId);
    if (!stillInHand) setSelectedShapeId(null);
  }, [snapshot?.me.hand, selectedShapeId]);

  const handleWordClick = (word: WordCard, slotIndex: number, e: React.MouseEvent) => {
    if (!snapshot || pending) return;
    if (snapshot.turn !== 'me') {
      showToast('انتظر دورك؛ الخصم يلعب الآن.', 'info');
      return;
    }
    if (snapshot.duel) return;
    if (!selectedShapeId) {
      soundManager.playCardSelect();
      showToast('اختر بطاقة شكل من يدك أولاً، ثم انقر الكلمة المطابقة لها.', 'info');
      return;
    }
    const shape = snapshot.me.hand.find((c) => c.id === selectedShapeId);
    if (!shape) return;
    sendMove({ type: 'match', shapeId: shape.id, slotIndex, wordId: word.id });
  };

  const handleDraw = () => {
    if (!snapshot || pending) return;
    if (snapshot.turn !== 'me') {
      showToast('انتظر دورك أولاً.', 'info');
      return;
    }
    if (!snapshot.canDraw) {
      soundManager.playMatchError();
      showToast('لديك بطاقة شكل مطابقة على الأرض؛ العب بها أولاً. يُسمح بالسحب فقط عند عدم وجود بديل (أو للاحتفاظ بالملك).', 'info');
      return;
    }
    soundManager.playCardDraw();
    sendMove({ type: 'draw' });
  };

  const handlePassBomb = () => {
    if (!snapshot?.bomb || snapshot.bomb.holder !== 'me' || pending) return;
    soundManager.playCardSelect();
    sendMove({ type: 'pass_bomb' });
  };

  const handleDuelAnswer = (category: GrammarCategory) => {
    if (!snapshot?.duel || pending) return;
    sendMove({ type: 'duel', category });
  };

  const confirmExit = async () => {
    setShowExitConfirm(false);
    if (onlineRoomCode && snapshot?.status === 'playing') {
      await forfeitOnlineMatch(onlineRoomCode);
    }
    onExitRef.current();
  };

  /* ------------------------- Derived render data ------------------------- */

  const activeSlotWords = useMemo(() => snapshot?.boardSlots.filter(Boolean).length || 0, [snapshot?.boardSlots]);
  const isFogFeature = snapshot?.feature === 'fog';
  const fogActive = !!snapshot && isFogFeature && snapshot.fogRevealUntil > 0 && effectiveNow >= snapshot.fogRevealUntil;
  const fogCountdown = snapshot && isFogFeature ? Math.max(0, Math.ceil((snapshot.fogRevealUntil - effectiveNow) / 1000)) : 0;
  const revealedSlot = snapshot?.revealed && effectiveNow < snapshot.revealed.until ? snapshot.revealed.slotIndex : null;
  const turnSeconds = snapshot?.cfg.turnSeconds || 0;
  const turnRemaining = turnDeadline ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)) : 0;
  const timerPercent = turnSeconds > 0 && turnDeadline ? Math.max(0, Math.min(100, (turnRemaining / turnSeconds) * 100)) : 100;
  const bombRemaining = snapshot?.bomb ? Math.max(0, Math.ceil((snapshot.bomb.expiresAt - effectiveNow) / 1000)) : 0;
  const canInteract = !!snapshot && snapshot.status === 'playing' && snapshot.turn === 'me' && !pending && !snapshot.duel && !paused;
  const myTurn = snapshot?.turn === 'me';
  const selectedShape = snapshot?.me.hand.find((c) => c.id === selectedShapeId) || null;
  const hasKing = !!snapshot?.me.hand.some((c) => c.shape === 'king');
  const kingPreserveDraw = !!snapshot?.canDraw && hasKing;

  /* ------------------------- Start / error screens ------------------------- */

  if (isStarting) {
    return (
      <div className="min-h-[100dvh] game-bg flex flex-col items-center justify-center gap-5 p-6 text-center">
        <BrandLogo className="h-24 w-auto animate-float-soft" />
        <Spinner className="w-8 h-8" />
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#2b1b4f]">جارٍ تجهيز المباراة…</h1>
          <p className="text-sm font-semibold text-[#6e6483] mt-1">نخلط بطاقات الكلمات والأشكال ونوزّع يدك.</p>
        </div>
      </div>
    );
  }

  if (startError || !snapshot) {
    return (
      <div className="min-h-[100dvh] game-bg flex items-center justify-center p-4">
        <div className="surface max-w-md w-full p-6 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-[#fef2f2] border-2 border-[#fecaca] flex items-center justify-center text-3xl">⚡</div>
          <h1 className="font-display text-xl font-extrabold text-[#2b1b4f]">تعذر بدء المباراة</h1>
          <p className="text-sm font-semibold text-[#6e6483] leading-relaxed">{startError || 'حدث خطأ غير متوقع.'}</p>
          <div className="flex gap-2 justify-center">
            <button type="button" className="btn btn-soft" onClick={() => onExitRef.current()}>
              العودة للرئيسية
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------- Render ------------------------- */

  return (
    <div dir="rtl" className="game-bg min-h-[100dvh] w-full flex flex-col text-[#2b1b4f] select-none">
      <ParticleExplosion events={particleEvents} flyingCards={flyingCards} />

      {/* Toast */}
      <div className="fixed top-[4.6rem] inset-x-0 z-[80] flex justify-center px-3 pointer-events-none">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              className={`max-w-md w-fit rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-extrabold text-center shadow-xl border-2 leading-relaxed ${
                toast.type === 'success'
                  ? 'bg-[#f0fdf4] border-[#86efac] text-[#166534]'
                  : toast.type === 'error'
                  ? 'bg-[#fef2f2] border-[#fca5a5] text-[#991b1b]'
                  : 'bg-white border-[#ddd0f3] text-[#4c1d95]'
              }`}
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Exit confirmation */}
      <AnimatePresence>
        {showExitConfirm && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ zIndex: 90 }}>
            <motion.div className="modal-panel max-w-sm" initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }}>
              <div className="p-5 text-center space-y-3">
                <div className="text-4xl">🚪</div>
                <h3 className="font-display text-lg font-extrabold">هل تريد الخروج من المباراة؟</h3>
                <p className="text-xs sm:text-sm text-[#6e6483] font-semibold leading-relaxed">
                  {onlineRoomCode
                    ? 'في المباريات الأونلاين يُسجّل الخروج انسحاباً وتُحتسب النتيجة للاعب الآخر.'
                    : 'إذا خرجت الآن فلن تُحتسب نتيجة هذه المباراة ولن تحصل على مكافآتها.'}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" className="btn btn-soft" onClick={() => setShowExitConfirm(false)}>
                    متابعة اللعب
                  </button>
                  <button type="button" className="btn btn-danger" onClick={confirmExit}>
                    {onlineRoomCode ? 'انسحاب' : 'خروج'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pause overlay (single-player) */}
      {paused && snapshot.status === 'playing' && (
        <div className="fixed inset-0 z-[82] bg-[#2b1b4f]/55 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="المباراة متوقفة مؤقتاً">
          <motion.div initial={{ opacity: 0, scale: 0.94, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="modal-panel max-w-xs w-full">
            <div className="p-5 text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-[#ede9fe] border-2 border-[#c4b5fd] flex items-center justify-center text-[#6d28d9]">
                <Pause size={28} />
              </div>
              <h3 className="font-display text-xl font-extrabold text-[#2b1b4f]">المباراة متوقفة مؤقتاً</h3>
              <p className="text-xs font-semibold text-[#6e6483] leading-relaxed">المؤقت متوقف ولن تُحسب أي حركة حتى تعود. يمكنك تعديل الإعدادات أو الاستئناف.</p>
              <div className="grid grid-cols-1 gap-2 pt-1">
                <button type="button" className="btn btn-primary w-full" onClick={togglePause}>
                  <Play size={17} /> استئناف اللعب
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-soft btn-sm" onClick={onOpenSettings}>
                    <Settings size={15} /> الإعدادات
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm text-[#b91c1c]"
                    onClick={() => {
                      setPaused(false);
                      setShowExitConfirm(true);
                    }}
                  >
                    <LogOut size={15} /> خروج
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Duel modal */}
      <AnimatePresence>
        {snapshot.duel?.active && snapshot.status === 'playing' && (
          <motion.div className="modal-backdrop" style={{ zIndex: 85 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              className="modal-panel max-w-md border-[#fcd34d]"
              initial={{ scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 10 }}
            >
              <div className="p-5 sm:p-6 text-center space-y-4 bg-gradient-to-b from-[#fffbeb] to-white">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#fef3c7] text-[#92400e] border border-[#fcd34d] px-3 py-1 text-xs font-black">
                  <Zap size={14} /> المبارزة الخاطفة
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#2b1b4f]">حدّد نوع الكلمة قبل أن يسبقك أحد!</h3>
                <p className="text-xs sm:text-sm text-[#6e6483] font-semibold leading-relaxed">
                  الإجابة الصحيحة تمنحك <strong className="text-[#15803d]">+2 نقطة</strong> وتخصم مثلها من الخصم، والخطأ بالعكس.
                </p>
                <div className="flex justify-center py-2">
                  <WordCardView card={snapshot.duel.word} size="lg" disabled />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['noun', 'اسم', 'small_triangle'],
                      ['verb', 'فعل', 'small_circle'],
                      ['particle', 'حرف', 'square'],
                      ['nominal_sentence', 'جملة اسمية', 'big_triangle'],
                      ['verbal_sentence', 'جملة فعلية', 'big_circle'],
                    ] as Array<[GrammarCategory, string, any]>
                  ).map(([cat, label, shape]) => (
                    <button
                      key={cat}
                      type="button"
                      disabled={pending}
                      onClick={() => handleDuelAnswer(cat)}
                      className={`btn btn-soft justify-start gap-2 ${cat === 'verbal_sentence' ? 'col-span-2' : ''}`}
                    >
                      <ShapeGlyph shape={shape} className="w-7 h-7 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-[#e9dff5] px-2 sm:px-4 py-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          {/* Exit + settings + pause */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" className="icon-btn !w-9 !h-9" onClick={() => setShowExitConfirm(true)} aria-label="الخروج من المباراة" title="خروج">
              <LogOut size={17} />
            </button>
            {!onlineRoomCode && (
              <button
                type="button"
                className="icon-btn !w-9 !h-9"
                onClick={togglePause}
                aria-label={paused ? 'استئناف المباراة' : 'إيقاف المباراة مؤقتاً'}
                title={paused ? 'استئناف' : 'إيقاف مؤقت'}
              >
                {paused ? <Play size={17} /> : <Pause size={17} />}
              </button>
            )}
            <button type="button" className="icon-btn !w-9 !h-9" onClick={onOpenSettings} aria-label="الإعدادات" title="الإعدادات">
              <Settings size={17} />
            </button>
          </div>

          {/* Center: turn, round, timer */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="hidden min-[400px]:flex flex-col items-center">
              <div className="relative w-11 h-11 flex items-center justify-center">
                <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                  <circle cx="22" cy="22" r="18" stroke="#efe7f8" strokeWidth="4.5" fill="none" />
                  {turnSeconds > 0 && myTurn && (
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      stroke={timerPercent < 30 ? '#dc2626' : '#0ea5a5'}
                      strokeWidth="4.5"
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={113}
                      strokeDashoffset={113 - (113 * timerPercent) / 100}
                      style={{ transition: 'stroke-dashoffset 0.3s linear' }}
                    />
                  )}
                </svg>
                <span className="absolute text-[11px] font-black text-[#2b1b4f]">
                  {turnSeconds > 0 && myTurn ? `${turnRemaining}` : myTurn ? '∞' : '…'}
                </span>
              </div>
            </div>
            <div className="text-center min-w-0">
              <div className={`text-[13px] sm:text-sm font-black leading-tight ${myTurn ? 'text-[#0b8484]' : 'text-[#8a6a1f]'}`}>
                {snapshot.status === 'finished' ? 'انتهت المباراة' : myTurn ? (snapshot.duel ? '⚡ حسم المبارزة' : 'دورك الآن') : `دور ${opponentTitle}`}
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-[#6e6483] mt-0.5 whitespace-nowrap">
                <span>الجولة {snapshot.round}</span>
                <span className="opacity-40">•</span>
                <span>{MODE_LABEL[mode] || 'مباراة'}</span>
                {snapshot.feature && (
                  <>
                    <span className="opacity-40 hidden sm:inline">•</span>
                    <span className="hidden sm:inline text-[#6d28d9]">{FEATURE_LABEL[snapshot.feature]}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Opponent */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="text-left min-w-0 hidden sm:block">
              <div className="text-xs font-black text-[#2b1b4f] truncate max-w-[150px]">{opponentTitle}</div>
              <div className="text-[11px] font-bold text-[#6e6483]">
                النقاط <strong className="text-[#2b1b4f]">{snapshot.opponent.score}</strong> • اليد {snapshot.opponent.handCount}
              </div>
            </div>
            <div ref={opponentAvatarRef} className="w-10 h-10 rounded-2xl bg-[#d9f5f3] border-2 border-[#7dd3d3] flex items-center justify-center text-xl shrink-0 overflow-hidden">
              {opponentInfo?.customAvatarUrl ? (
                <img src={opponentInfo.customAvatarUrl} alt={opponentTitle} className="w-full h-full object-cover" />
              ) : (
                <span>{opponentAvatar}</span>
              )}
            </div>
            <div className="sm:hidden text-right max-[350px]:hidden">
              <div className="text-[11px] font-black leading-tight">{snapshot.opponent.score} نقطة</div>
              <div className="text-[9px] font-bold text-[#6e6483]">يد {snapshot.opponent.handCount}</div>
            </div>
          </div>
        </div>
      </header>

      {/* Bomb banner */}
      {snapshot.bomb && snapshot.status === 'playing' && (
        <div className={`px-3 py-2 border-b-2 flex items-center justify-between gap-2 flex-wrap ${bombRemaining <= 4 ? 'bg-[#dc2626] border-[#991b1b] text-white' : 'bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]'}`}>
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
            <Bomb size={18} className={bombRemaining <= 4 ? 'animate-bounce' : ''} />
            <span>
              القنبلة الموقوتة: {bombRemaining} ث • بيد {snapshot.bomb.holder === 'me' ? 'أنت' : opponentTitle}
            </span>
          </div>
          {snapshot.bomb.holder === 'me' && canInteract && (
            <button
              type="button"
              onClick={handlePassBomb}
              className="btn btn-sm bg-[#f5b324] text-[#2b1b4f] border-[#d9970f] shadow-none hover:bg-[#fbbf3c]"
            >
              مرّرها للخصم (5 ث) ←
            </button>
          )}
        </div>
      )}

      {/* Fog banner */}
      {isFogFeature && fogCountdown > 0 && snapshot.status === 'playing' && (
        <div className="px-3 py-2 bg-gradient-to-l from-[#4c1d95] to-[#6d28d9] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 text-center border-b-2 border-[#3b1580]">
          <Hourglass size={16} />
          <span>ضباب الذاكرة: احفظ مواقع الكلمات قبل أن تنقلب ({fogCountdown} ث)</span>
        </div>
      )}

      {/* Tutorial tip */}
      {isTutorial && snapshot.status === 'playing' && (
        <div className="px-3 py-2 bg-[#ecfdf5] border-b border-[#a7f3d0] text-[#065f46] text-[11px] sm:text-xs font-bold flex items-center justify-center gap-2 text-center">
          <Sparkles size={15} />
          <span>
            {focusCategory
              ? `تدريب مركّز على ${categoryLabel(focusCategory)}: اقرأ الكلمة واختر الشكل الصحيح.`
              : 'اختر بطاقة الشكل من يدك ثم انقر الكلمة المطابقة. لا توجد مهلة زمنية في التدريب.'}
          </span>
        </div>
      )}

      {/* Main area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 sm:py-3 flex flex-col justify-center gap-2">
        {/* Status strip */}
        <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs font-bold text-[#6e6483] px-1">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#e9dff5] px-2 py-0.5">
              <span className="text-[#0ea5a5]">كلمات البنك</span> {snapshot.wordBankCount}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#e9dff5] px-2 py-0.5">
              <span className="text-[#6d28d9]">أشكال البنك</span> {snapshot.shapeBankCount}
            </span>
            <span className="hidden sm:inline">على الأرض: {activeSlotWords}/8</span>
          </div>
          <div className="text-left min-w-0">
            {snapshot.duel ? (
              <span className="text-[#b45309]">أكمل المبارزة أولاً</span>
            ) : selectedShape ? (
              <span className="text-[#0b8484]">اخترت «{selectedShape.label}» — انقر الكلمة المطابقة</span>
            ) : myTurn ? (
              <span>اختر بطاقة شكل من يدك</span>
            ) : (
              <span>بانتظار دورك…</span>
            )}
          </div>
        </div>

        {/* Mobile compact banks */}
        <div className="flex sm:hidden items-stretch gap-2">
          <button
            type="button"
            onClick={handleDraw}
            disabled={!canInteract || !snapshot.canDraw || snapshot.shapeBankCount <= 0}
            className={`flex-1 rounded-2xl border-2 px-3 py-2 flex items-center gap-2 text-right transition-all ${
              canInteract && snapshot.canDraw && snapshot.shapeBankCount > 0
                ? 'bg-white border-[#0ea5a5] shadow-md'
                : 'bg-white/70 border-[#e9dff5] opacity-80'
            }`}
          >
            <div className="w-8 aspect-[5/7] rounded-md overflow-hidden border border-[#c7b6e6] shrink-0">
              <CardBackView size="auto" className="!rounded-md !border-0 !shadow-none" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black leading-tight text-[#2b1b4f]">بنك الأشكال ({snapshot.shapeBankCount})</div>
              <div className={`text-[10px] font-bold leading-tight mt-0.5 ${canInteract && snapshot.canDraw && snapshot.shapeBankCount > 0 ? 'text-[#0b8484]' : 'text-[#857b98]'}`}>
                {kingPreserveDraw ? 'احتفظ بالملك واسحب' : snapshot.canDraw && snapshot.shapeBankCount > 0 ? 'انقر للسحب' : 'تُسحب عند الحاجة'}
              </div>
            </div>
          </button>
          <div className="flex-1 rounded-2xl border-2 border-[#e9dff5] bg-white/70 px-3 py-2 flex items-center gap-2">
            <div className="w-8 aspect-[5/7] rounded-md overflow-hidden border border-[#c7b6e6] shrink-0">
              <CardBackView size="auto" className="!rounded-md !border-0 !shadow-none" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black leading-tight text-[#2b1b4f]">بنك الكلمات ({snapshot.wordBankCount})</div>
              <div className="text-[10px] font-bold leading-tight mt-0.5 text-[#857b98]">دفعات من 8 كروت</div>
            </div>
          </div>
        </div>

        {/* Board with side banks */}
        <div className="flex items-center justify-center gap-2 sm:gap-4">
          <div className="hidden sm:flex shrink-0 flex-col items-center">
            <CardBankDeckView
              type="shape"
              remainingCount={snapshot.shapeBankCount}
              canDraw={canInteract && snapshot.canDraw && snapshot.shapeBankCount > 0}
              onDraw={handleDraw}
              size="bank"
            />
          </div>

          <div
            className="grid grid-cols-4 gap-1.5 sm:gap-2.5 md:gap-3 w-full flex-1"
            style={{ maxWidth: 'min(720px, max(286px, calc((100dvh - 360px) / 0.7)))' }}
          >
            {snapshot.boardSlots.map((word, idx) => {
              if (!word) {
                return (
                  <div
                    key={`empty_${idx}`}
                    className="playing-card !border-dashed !border-[#d9ccec] !bg-white/40 !shadow-none flex flex-col items-center justify-center text-center gap-1"
                    aria-hidden="true"
                  >
                    <span className="text-[clamp(12px,10cqw,22px)] opacity-50">🃏</span>
                    <span className="text-[clamp(7px,5.5cqw,11px)] font-bold text-[#a59bb8]">خانة فارغة</span>
                  </div>
                );
              }
              const forceHide = fogActive && revealedSlot !== idx && !word.hidden;
              const card: WordCard = forceHide ? { ...word, hidden: true, text: '', explanation: '' } : word;
              const isShaking = shakeSlot === idx;
              return (
                <motion.div
                  key={`${idx}_${word.id}`}
                  animate={isShaking ? { x: [-5, 5, -3, 3, 0] } : {}}
                  transition={{ duration: 0.35 }}
                  className="w-full relative"
                >
                  <WordCardView
                    card={card}
                    size="auto"
                    isTargetable={canInteract}
                    disabled={!canInteract}
                    mismatch={isShaking}
                    showCategoryHint={isTutorial}
                    onClick={(e: React.MouseEvent) => handleWordClick(word, idx, e)}
                  />
                  {revealedSlot === idx && (
                    <span className="absolute -top-1.5 -right-1.5 z-20 rounded-full bg-[#dc2626] text-white text-[9px] font-black px-1.5 py-0.5 shadow">
                      انكشفت
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>

          <div className="hidden sm:flex shrink-0 flex-col items-center">
            <CardBankDeckView type="word" remainingCount={snapshot.wordBankCount} size="bank" />
          </div>
        </div>

        {snapshot.wordBankCount === 0 && activeSlotWords > 0 && (
          <div className="text-center text-[11px] font-bold text-[#6e6483]">أفرغ الكروت المتبقية على الأرض لإنهاء المباراة.</div>
        )}
      </main>

      {/* Footer: player hand */}
      <footer className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#e9dff5] px-2 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-6xl mx-auto flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div ref={playerAvatarRef} className="w-10 h-10 rounded-2xl bg-[#ede9fe] border-2 border-[#c4b5fd] flex items-center justify-center text-xl shrink-0 overflow-hidden">
                {userProfile.customAvatarUrl ? (
                  <img src={userProfile.customAvatarUrl} alt={userProfile.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{userProfile.avatar}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate max-w-[150px] sm:max-w-[220px]">{userProfile.name || userProfile.username}</div>
                <div className="text-[11px] font-bold text-[#6e6483]">
                  النقاط <strong className="text-[#6d28d9] text-sm">{snapshot.me.score}</strong> • في يدك {snapshot.me.hand.length} بطاقات
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDraw}
              disabled={!canInteract || !snapshot.canDraw || snapshot.shapeBankCount <= 0}
              title={
                !snapshot.canDraw
                  ? 'لا يمكنك السحب لأن لديك بطاقة شكل مطابقة على الأرض (أو لتوفّر بديل).'
                  : kingPreserveDraw
                  ? 'يمكنك الاحتفاظ بالملك والسحب من البنك بدلاً من لعبه الآن'
                  : 'اسحب بطاقة من بنك الأشكال'
              }
              className={`btn btn-sm sm:btn ${snapshot.canDraw && canInteract && snapshot.shapeBankCount > 0 ? (kingPreserveDraw ? 'btn-gold' : 'btn-teal') : 'btn-soft opacity-60'}`}
            >
              {kingPreserveDraw ? '👑 احتفظ بالملك واسحب' : 'اسحب بطاقة'}
            </button>
          </div>

          {/* Hand */}
          <div className="flex items-end justify-center gap-1.5 sm:gap-2.5 overflow-x-auto overflow-y-visible no-scrollbar pt-2 pb-1 min-h-[112px] sm:min-h-[168px]">
            {snapshot.me.hand.length === 0 && (
              <div className="text-xs font-bold text-[#857b98] py-8">لا توجد بطاقات في يدك — تُسحب تلقائياً عند إفراغ يدك.</div>
            )}
            {snapshot.me.hand.map((shape) => (
              <div key={shape.id} className="shrink-0">
                <ShapeCardView
                  card={shape}
                  size="hand"
                  isSelected={selectedShapeId === shape.id}
                  isPlayable={canInteract}
                  disabled={!canInteract}
                  onClick={() => {
                    if (!canInteract) return;
                    soundManager.playCardSelect();
                    triggerHaptic('selection');
                    setSelectedShapeId((prev) => (prev === shape.id ? null : shape.id));
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
