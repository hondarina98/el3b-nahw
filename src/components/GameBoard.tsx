/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShapeCard,
  WordCard,
  Player,
  MatchMistake,
  GameMode,
  UserProfile,
  GameSettings,
  BotDifficulty,
  DeckSizeOption,
  SpecialFeaturesConfig,
  GrammarCategory,
} from '../game/types';
import {
  validateMatch,
  calculatePlayerScore,
  botSelectMove,
  generateShapeDeck,
  generateWordDeck,
  getBotReactionDelay,
  canPlayerDrawFromShapeBank,
} from '../game/rules';
import { ShapeCardView, WordCardView, CardBankDeckView } from './CardViews';
import { ParticleExplosion, ParticleEffectEvent, FlyingCardEvent } from './ParticleExplosion';
import { soundManager } from '../utils/sound';
import {
  subscribeToOnlineRoom,
  updateOnlineGameState,
  sendRoomHeartbeat,
  cancelOnlineRoom,
  forfeitOnlineMatch,
} from '../services/multiplayer';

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
  turnDurationSeconds?: number; // 0 = unlimited, default 30
  deckSize?: DeckSizeOption;
  botDifficulty?: BotDifficulty;
  specialFeatures?: SpecialFeaturesConfig;
  onlineRoomCode?: string;
  onlineRole?: 'host' | 'guest';
  onlineInitialData?: any;
  onGameEnd: (results: {
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
  }) => void;
  onExitGame: () => void;
  onOpenSettings: () => void;
  onCardMatchedLive?: (wordCard: WordCard, shapeCard: ShapeCard) => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  mode,
  userProfile,
  settings,
  opponentInfo = { name: 'المعلم النحوي الذكي', avatar: '🦉', level: 5, isBot: true },
  turnDurationSeconds = 30,
  deckSize = 'large',
  botDifficulty = 'medium',
  specialFeatures = { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false },
  onlineRoomCode,
  onlineRole,
  onlineInitialData,
  onGameEnd,
  onExitGame,
  onOpenSettings,
  onCardMatchedLive,
}) => {
  // Game decks
  const [wordBank, setWordBank] = useState<WordCard[]>([]);
  const [shapeBank, setShapeBank] = useState<ShapeCard[]>([]);

  // Board state: EXACTLY 8 SLOTS (null = empty slot that stays empty until batch refresh)
  const [boardSlots, setBoardSlots] = useState<(WordCard | null)[]>(Array(8).fill(null));

  // Players
  const [player, setPlayer] = useState<Player>({
    id: 'user_player',
    name: userProfile.name || userProfile.username,
    avatar: userProfile.avatar,
    customAvatarUrl: userProfile.customAvatarUrl,
    isBot: false,
    hand: [],
    capturedWords: [],
    jokersPlayed: [],
    score: 0,
    level: userProfile.level,
    color: '#8B5CF6',
  });

  const [opponent, setOpponent] = useState<Player>({
    id: 'opponent_player',
    name: opponentInfo.name,
    avatar: opponentInfo.avatar,
    customAvatarUrl: opponentInfo.customAvatarUrl,
    isBot: opponentInfo.isBot,
    hand: [],
    capturedWords: [],
    jokersPlayed: [],
    score: 0,
    level: opponentInfo.level,
    color: '#06B6D4',
  });

  // Turn management
  const [currentTurn, setCurrentTurn] = useState<'player' | 'opponent'>('player');
  const [selectedShapeCardId, setSelectedShapeCardId] = useState<string | null>(null);
  const [turnTimer, setTurnTimer] = useState<number>(turnDurationSeconds);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [matchCount, setMatchCount] = useState<number>(0);

  // Particles & Animations
  const [particleEvents, setParticleEvents] = useState<ParticleEffectEvent[]>([]);
  const [flyingCardEvents, setFlyingCardEvents] = useState<FlyingCardEvent[]>([]);
  const [shakeSlotIndex, setShakeSlotIndex] = useState<number | null>(null);

  // Mistakes log
  const [matchMistakes, setMatchMistakes] = useState<MatchMistake[]>([]);
  const [quickToast, setQuickToast] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Score pile refs for card merge destination
  const playerScoreRef = useRef<HTMLDivElement>(null);
  const opponentScoreRef = useRef<HTMLDivElement>(null);

  // Game cycle flags
  const [isGameInitialized, setIsGameInitialized] = useState<boolean>(false);
  const [gameFinished, setGameFinished] = useState<boolean>(false);

  // --- ROUND & SEQUENTIAL SPECIAL FEATURES STATE ---
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [roundMatchCount, setRoundMatchCount] = useState<number>(0);

  // Active features list based on configuration
  const activeFeaturesList = useMemo(() => {
    const list: ('bomb' | 'fog' | 'duel')[] = [];
    if (specialFeatures.tickingBomb) list.push('bomb');
    if (specialFeatures.fogOfWar) list.push('fog');
    if (specialFeatures.suddenDeathDuel) list.push('duel');
    return list;
  }, [specialFeatures.tickingBomb, specialFeatures.fogOfWar, specialFeatures.suddenDeathDuel]);

  // Which feature is active for the current round (rotates one feature per round)
  const activeFeatureForCurrentRound: 'bomb' | 'fog' | 'duel' | null = useMemo(() => {
    if (activeFeaturesList.length === 0) return null;
    return activeFeaturesList[(currentRound - 1) % activeFeaturesList.length];
  }, [activeFeaturesList, currentRound]);

  // 1. Ticking Grammar Bomb
  const [activeBomb, setActiveBomb] = useState<{
    word: WordCard;
    holder: 'player' | 'opponent';
    timer: number;
  } | null>(null);

  // 2. Fog of War
  const [isFogActive, setIsFogActive] = useState<boolean>(false);
  const [fogRevealCountdown, setFogRevealCountdown] = useState<number>(0);
  const [revealedMistakeSlotIndex, setRevealedMistakeSlotIndex] = useState<number | null>(null);

  // 3. Sudden Death Duel
  const [activeDuel, setActiveDuel] = useState<{
    word: WordCard;
    active: boolean;
    resolved: boolean;
  } | null>(null);
  const [duelTriggeredForRound, setDuelTriggeredForRound] = useState<boolean>(false);

  // Initialize Game with configurable deck size or online room data
  useEffect(() => {
    if (onlineRoomCode && onlineInitialData?.gameState) {
      const gState = onlineInitialData.gameState;
      setBoardSlots(gState.boardSlots);
      setWordBank(gState.wordBank);
      setShapeBank(gState.shapeBank);

      const isHost = onlineRole === 'host';
      const myHand = isHost ? gState.hostHand : gState.guestHand;
      const oppHand = isHost ? gState.guestHand : gState.hostHand;
      const oppProfile = isHost ? onlineInitialData.guest : onlineInitialData.host;

      setPlayer((prev) => ({
        ...prev,
        name: userProfile.name || userProfile.username,
        avatar: userProfile.avatar,
        customAvatarUrl: userProfile.customAvatarUrl,
        level: userProfile.level,
        hand: myHand,
        capturedWords: [],
        jokersPlayed: [],
        score: isHost ? gState.hostScore : gState.guestScore,
      }));

      setOpponent((prev) => ({
        ...prev,
        name: oppProfile?.name || opponentInfo.name,
        avatar: oppProfile?.avatar || opponentInfo.avatar,
        customAvatarUrl: opponentInfo.customAvatarUrl,
        level: oppProfile?.level || opponentInfo.level,
        hand: oppHand,
        capturedWords: [],
        jokersPlayed: [],
        score: isHost ? gState.guestScore : gState.hostScore,
        isBot: false,
      }));

      setCurrentTurn(gState.currentTurn === onlineRole ? 'player' : 'opponent');
      setTurnTimer(turnDurationSeconds);
      soundManager.playCardDraw();
      setIsGameInitialized(true);
      return;
    }

    const rawWordDeck = generateWordDeck(deckSize);
    let rawShapeDeck = generateShapeDeck(deckSize);

    if (mode === 'expert') {
      rawShapeDeck = rawShapeDeck.filter((s) => s.shape !== 'king' && s.shape !== 'wazir');
    }

    // 8 word cards for the board slots
    const initialBoard = rawWordDeck.slice(0, 8);
    const remainingWords = rawWordDeck.slice(8);

    // Initial hands: exactly 4 cards for player, 4 for opponent
    const initialPlayerHand = rawShapeDeck.slice(0, 4);
    const initialOpponentHand = rawShapeDeck.slice(4, 8);
    const remainingShapes = rawShapeDeck.slice(8);

    setBoardSlots(initialBoard);
    setWordBank(remainingWords);
    setShapeBank(remainingShapes);

    setPlayer((prev) => ({
      ...prev,
      name: userProfile.name || userProfile.username,
      avatar: userProfile.avatar,
      customAvatarUrl: userProfile.customAvatarUrl,
      level: userProfile.level,
      hand: initialPlayerHand,
      capturedWords: [],
      jokersPlayed: [],
      score: 0,
    }));

    setOpponent((prev) => ({
      ...prev,
      name: opponentInfo.name,
      avatar: opponentInfo.avatar,
      customAvatarUrl: opponentInfo.customAvatarUrl,
      level: opponentInfo.level,
      hand: initialOpponentHand,
      capturedWords: [],
      jokersPlayed: [],
      score: 0,
    }));

    setCurrentTurn('player');
    setTurnTimer(turnDurationSeconds);
    soundManager.playCardDraw();

    // Trigger initial Fog of War timer ONLY if Round 1 active feature is fog
    if (activeFeaturesList.length > 0 && activeFeaturesList[0] === 'fog') {
      setIsFogActive(false);
      setFogRevealCountdown(5);
    } else {
      setIsFogActive(false);
      setFogRevealCountdown(0);
    }

    setIsGameInitialized(true);
  }, []);

  // Real-time Online Room Synchronization & Network Heartbeat Monitor
  useEffect(() => {
    if (!onlineRoomCode || !onlineRole) return;

    // Send immediate heartbeat
    sendRoomHeartbeat(onlineRoomCode, onlineRole);

    const heartbeatInterval = setInterval(() => {
      sendRoomHeartbeat(onlineRoomCode, onlineRole);
    }, 10000);

    // Listen to network disconnection or window unload for automatic forfeit
    const handleNetworkLoss = () => {
      forfeitOnlineMatch(onlineRoomCode, onlineRole, 'انقطع اتصال الإنترنت لدى اللاعب.');
    };

    const handleWindowUnload = () => {
      forfeitOnlineMatch(onlineRoomCode, onlineRole, 'أغلق اللاعب نافذة اللعبة.');
    };

    window.addEventListener('offline', handleNetworkLoss);
    window.addEventListener('beforeunload', handleWindowUnload);

    const unsubscribe = subscribeToOnlineRoom(onlineRoomCode, (roomData) => {
      if (!roomData) return;

      // 1. Automatic Forfeit Detection (الانسحاب التلقائي)
      if (roomData.status === 'forfeited') {
        const isWinner = roomData.winner === onlineRole;
        if (isWinner) {
          soundManager.playVictoryFanfare();
          showToast('🏆 انسحب اللاعب الآخر من المباراة! تم احتساب الفوز والنقاط لك تلقائياً.', 'success');
          finishGame('player');
        } else {
          soundManager.playMatchError();
          showToast('تم تسجيل انسحابك من المباراة.', 'error');
          finishGame('opponent');
        }
        return;
      }

      // 2. Check if room was peacefully cancelled
      if (roomData.status === 'cancelled') {
        soundManager.playMatchError();
        showToast(roomData.cancelReason || 'تم إلغاء المباراة من قبل اللاعب الآخر.', 'error');
        setTimeout(() => {
          onExitGame();
        }, 2200);
        return;
      }

      // 3. Robust timeout check: only trigger if other player has been completely silent for > 60 seconds
      const otherPlayer = onlineRole === 'host' ? roomData.guest : roomData.host;
      if (otherPlayer && roomData.status === 'playing') {
        const timeSinceLastSeen = Date.now() - (otherPlayer.lastSeen || 0);
        if (timeSinceLastSeen > 60000) {
          const otherRole = onlineRole === 'host' ? 'guest' : 'host';
          forfeitOnlineMatch(onlineRoomCode, otherRole, 'انقطع اتصال اللاعب بالإنترنت وتجاوزت المهلة (الانسحاب التلقائي).');
          return;
        }
      }

      const gState = roomData.gameState;
      if (!gState) return;

      // 4. Synchronize board state & banks in real-time
      setBoardSlots(gState.boardSlots);
      setWordBank(gState.wordBank);
      setShapeBank(gState.shapeBank);

      // 5. Synchronize scores
      const oppScore = onlineRole === 'host' ? gState.guestScore : gState.hostScore;
      setOpponent((prev) => ({
        ...prev,
        score: oppScore,
      }));

      const myScore = onlineRole === 'host' ? gState.hostScore : gState.guestScore;
      setPlayer((prev) => ({
        ...prev,
        score: myScore,
      }));

      // 6. Synchronize active turn
      const isMyTurn = gState.currentTurn === onlineRole;
      setCurrentTurn(isMyTurn ? 'player' : 'opponent');

      // 7. Notify if opponent made a move
      if (gState.lastMove && gState.lastMove.by !== onlineRole) {
        soundManager.playMatchSuccess();
        showToast(`لعب الخصم: ${gState.lastMove.shapeLabel} مع "${gState.lastMove.matchedWordText}"`, 'info');
      }
    });

    return () => {
      clearInterval(heartbeatInterval);
      window.removeEventListener('offline', handleNetworkLoss);
      window.removeEventListener('beforeunload', handleWindowUnload);
      unsubscribe();
    };
  }, [onlineRoomCode, onlineRole]);

  // Fog of War 5s countdown timer: cards are 100% visible during countdown!
  useEffect(() => {
    if (activeFeatureForCurrentRound !== 'fog' || fogRevealCountdown <= 0) {
      if (activeFeatureForCurrentRound === 'fog' && fogRevealCountdown === 0) {
        setIsFogActive(true);
      } else if (activeFeatureForCurrentRound !== 'fog') {
        setIsFogActive(false);
      }
      return;
    }

    // During countdown, cards MUST be fully visible
    setIsFogActive(false);

    const timer = setInterval(() => {
      setFogRevealCountdown((prev) => {
        if (prev <= 1) {
          setIsFogActive(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [fogRevealCountdown, activeFeatureForCurrentRound]);

  // Ticking Bomb Timer countdown
  useEffect(() => {
    if (!activeBomb) return;

    const timer = setInterval(() => {
      setActiveBomb((prev) => {
        if (!prev) return null;
        if (prev.timer <= 1) {
          // BOMB EXPLODED!
          soundManager.playMatchError();
          const victim = prev.holder;
          if (victim === 'player') {
            showToast('💥 انفجرت القنبلة النحوية! خسرت -2 نقطة!', 'error');
            setPlayer((p) => ({ ...p, score: Math.max(0, p.score - 2) }));
          } else {
            showToast('💥 انفجرت القنبلة بالخصم! خسر -2 نقطة!', 'success');
            setOpponent((p) => ({ ...p, score: Math.max(0, p.score - 2) }));
          }
          return null;
        }
        return { ...prev, timer: prev.timer - 1 };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeBomb]);

  // Turn Timer countdown
  useEffect(() => {
    if (turnDurationSeconds <= 0) return;

    const interval = setInterval(() => {
      setTurnTimer((prev) => {
        if (prev <= 1) {
          handleTimeoutSkip();
          return turnDurationSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [currentTurn, turnDurationSeconds]);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setQuickToast({ text, type });
    setTimeout(() => {
      setQuickToast((curr) => (curr?.text === text ? null : curr));
    }, 2400);
  };

  // Turn timeout: skip to next player
  const handleTimeoutSkip = () => {
    soundManager.playCardSelect();
    if (currentTurn === 'player') {
      showToast('انتهت مهلة الدور! تم تخطي دورك للخصم.', 'info');
      setCurrentTurn('opponent');
    } else {
      showToast('انتهى دور الخصم! حان دورك الآن.', 'info');
      setCurrentTurn('player');
    }
    setTurnTimer(turnDurationSeconds);
  };

  // Helper: check if player has any shape that can match any non-null card on board
  const activeBoardWords = boardSlots.filter((w): w is WordCard => w !== null);
  const playerHasValidMatch = player.hand.some((shape) =>
    activeBoardWords.some((word) => validateMatch(shape, word))
  );

  // Trigger Framer Motion Particles & Flying Merging Cards
  const triggerParticleAndCardMerge = (
    x: number,
    y: number,
    shape: ShapeCard,
    word: WordCard,
    isPlayer: boolean
  ) => {
    const isJoker = shape.shape === 'king' || shape.shape === 'wazir';
    const evtId = `particle_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    setParticleEvents((prev) => [
      ...prev,
      {
        id: evtId,
        x,
        y,
        color: shape.color || (isJoker ? '#EAB308' : '#8B5CF6'),
        text: isJoker ? `${shape.label} (+${shape.bonusPoints} نقطة)` : 'مطابقة نحوية صحيحة! +1',
        isJoker,
      },
    ]);

    setTimeout(() => {
      setParticleEvents((prev) => prev.filter((e) => e.id !== evtId));
    }, 1400);

    const targetElement = isPlayer ? playerScoreRef.current : opponentScoreRef.current;
    let targetX = window.innerWidth / 2;
    let targetY = isPlayer ? window.innerHeight - 50 : 50;

    if (targetElement) {
      const rect = targetElement.getBoundingClientRect();
      targetX = rect.left + rect.width / 2;
      targetY = rect.top + rect.height / 2;
    }

    const flyId = `fly_${Date.now()}`;
    setFlyingCardEvents((prev) => [
      ...prev,
      {
        id: flyId,
        startX: x,
        startY: y,
        targetX,
        targetY,
        label: word.text,
        color: shape.color || '#8B5CF6',
      },
    ]);

    setTimeout(() => {
      setFlyingCardEvents((prev) => prev.filter((c) => c.id !== flyId));
    }, 700);
  };

  // Execute Match
  const executeMatch = (
    actor: 'player' | 'opponent',
    shapeCard: ShapeCard,
    wordCard: WordCard,
    slotIndex: number,
    coords: { clientX: number; clientY: number }
  ) => {
    const isPlayer = actor === 'player';
    const isJoker = shapeCard.shape === 'king' || shapeCard.shape === 'wazir';

    if (isJoker) {
      soundManager.playJokerPower();
    } else {
      soundManager.playMatchSuccess();
    }

    triggerParticleAndCardMerge(coords.clientX, coords.clientY, shapeCard, wordCard, isPlayer);

    // Update match count for round and game
    const nextRoundMatches = roundMatchCount + 1;
    setRoundMatchCount(nextRoundMatches);
    const nextMatchCount = matchCount + 1;
    setMatchCount(nextMatchCount);

    // Trigger Ticking Bomb ONLY if current round feature is 'bomb'
    if (activeFeatureForCurrentRound === 'bomb' && nextRoundMatches % 3 === 0 && !activeBomb) {
      setActiveBomb({
        word: wordCard,
        holder: isPlayer ? 'opponent' : 'player',
        timer: 10,
      });
      showToast('💣 ظهرت القنبلة النحوية الموقوتة! فككها بسرعة أو مررها!', 'info');
    }

    // Trigger Sudden Death Duel ONLY if current round feature is 'duel'
    if (activeFeatureForCurrentRound === 'duel' && !duelTriggeredForRound && nextRoundMatches >= 2) {
      setDuelTriggeredForRound(true);
      setActiveDuel({
        word: wordCard,
        active: true,
        resolved: false,
      });
    }

    // 1. UPDATE PLAYER / OPPONENT HAND & SCORE
    let gameEndedWinner: 'player' | 'opponent' | null = null;
    const isKing = shapeCard.shape === 'king';
    const kingUsesLeft = shapeCard.usesLeft !== undefined ? shapeCard.usesLeft : 2;

    if (isPlayer) {
      setPlayer((prev) => {
        const nextCaptured = [...prev.capturedWords, wordCard];
        let nextHand: ShapeCard[];
        let nextJokers: ShapeCard[];

        // RULE: King card can be played twice!
        // On 1st use (usesLeft === 2 or > 1), it stays in hand with usesLeft = 1!
        if (isKing && kingUsesLeft > 1) {
          nextHand = prev.hand.map((c) =>
            c.id === shapeCard.id ? { ...c, usesLeft: 1 } : c
          );
          nextJokers = [...prev.jokersPlayed, { ...shapeCard, id: `${shapeCard.id}_use1`, bonusPoints: 2 }];
        } else {
          // Second use of King, regular card, or Wazir: discarded from hand
          nextHand = prev.hand.filter((c) => c.id !== shapeCard.id);
          nextJokers = isJoker ? [...prev.jokersPlayed, shapeCard] : prev.jokersPlayed;
        }

        // Check if hand reaches 0
        if (nextHand.length === 0) {
          if (shapeBank.length > 0) {
            const dealCount = Math.min(4, shapeBank.length);
            const newDeal = shapeBank.slice(0, dealCount);
            setShapeBank((prevDeck) => prevDeck.slice(dealCount));
            nextHand = newDeal;
            showToast(`أنهيت كروتك! تم سحب ${dealCount} كروت جديدة من بنك الأشكال 🎉`, 'info');
          } else {
            // Shape bank exhausted AND player hand emptied -> Player wins immediately!
            gameEndedWinner = 'player';
          }
        }

        const nextScore = calculatePlayerScore({
          capturedWords: nextCaptured,
          jokersPlayed: nextJokers,
        });

        return {
          ...prev,
          hand: nextHand,
          capturedWords: nextCaptured,
          jokersPlayed: nextJokers,
          score: nextScore,
        };
      });

      setSelectedShapeCardId(null);
      if (isKing && kingUsesLeft > 1) {
        showToast('👑 لعبت بكارت الملك للمرة الأولى (+2 نقطة)، ويبقى كارت الملك معك في يدك لتلعب به مرة ثانية!', 'success');
      } else if (isKing && kingUsesLeft <= 1) {
        showToast('👑 استخدمت كارت الملك للمرة الثانية والأخيرة! (+2 نقطة)', 'success');
      } else if (shapeCard.shape === 'wazir') {
        showToast('📜 استخدمت كارت الوزير! +2 نقطة', 'success');
      } else {
        showToast('مطابقة صحيحة! 🎯', 'success');
      }

      if (onCardMatchedLive) {
        onCardMatchedLive(wordCard, shapeCard);
      }
    } else {
      setOpponent((prev) => {
        const nextCaptured = [...prev.capturedWords, wordCard];
        let nextHand: ShapeCard[];
        let nextJokers: ShapeCard[];

        if (isKing && kingUsesLeft > 1) {
          nextHand = prev.hand.map((c) =>
            c.id === shapeCard.id ? { ...c, usesLeft: 1 } : c
          );
          nextJokers = [...prev.jokersPlayed, { ...shapeCard, id: `${shapeCard.id}_use1`, bonusPoints: 2 }];
        } else {
          nextHand = prev.hand.filter((c) => c.id !== shapeCard.id);
          nextJokers = isJoker ? [...prev.jokersPlayed, shapeCard] : prev.jokersPlayed;
        }

        if (nextHand.length === 0) {
          if (shapeBank.length > 0) {
            const dealCount = Math.min(4, shapeBank.length);
            const newDeal = shapeBank.slice(0, dealCount);
            setShapeBank((prevDeck) => prevDeck.slice(dealCount));
            nextHand = newDeal;
          } else {
            // Shape bank exhausted AND opponent hand emptied -> Opponent wins!
            gameEndedWinner = 'opponent';
          }
        }

        const nextScore = calculatePlayerScore({
          capturedWords: nextCaptured,
          jokersPlayed: nextJokers,
        });

        return {
          ...prev,
          hand: nextHand,
          capturedWords: nextCaptured,
          jokersPlayed: nextJokers,
          score: nextScore,
        };
      });
    }

    // 2. CRITICAL BOARD RULE: SLOTS REMAIN EMPTY!
    // The matched slot is emptied (set to null). It is NOT replaced one-by-one!
    setBoardSlots((prevSlots) => {
      const updated = [...prevSlots];
      updated[slotIndex] = null;

      // Check if ALL 8 slots are now empty!
      const allSlotsEmpty = updated.every((slot) => slot === null);
      if (allSlotsEmpty) {
        if (wordBank.length > 0) {
          const dealCount = Math.min(8, wordBank.length);
          const newBatch = wordBank.slice(0, dealCount);
          setWordBank((prev) => prev.slice(dealCount));
          soundManager.playCardDraw();

          // Advance round and switch to next special feature in rotation!
          setCurrentRound((prevRound) => {
            const nextRound = prevRound + 1;
            const nextFeature =
              activeFeaturesList.length > 0
                ? activeFeaturesList[(nextRound - 1) % activeFeaturesList.length]
                : null;

            // Reset round states
            setActiveBomb(null);
            setActiveDuel(null);
            setDuelTriggeredForRound(false);
            setRoundMatchCount(0);

            const featureTitleMap: Record<'bomb' | 'fog' | 'duel', string> = {
              bomb: '💣 القنبلة الموقوتة',
              fog: '🌫️ ضباب الذاكرة',
              duel: '⚡ المبارزة الخاطفة',
            };

            if (nextFeature === 'fog') {
              setIsFogActive(false);
              setFogRevealCountdown(5);
              showToast(`الجولة ${nextRound}: تفعيل ${featureTitleMap[nextFeature]}! احفظ الكروت (5ث)!`, 'info');
            } else if (nextFeature) {
              setIsFogActive(false);
              setFogRevealCountdown(0);
              showToast(`الجولة ${nextRound}: تفعيل ${featureTitleMap[nextFeature]}!`, 'info');
            } else {
              setIsFogActive(false);
              setFogRevealCountdown(0);
              showToast(`الجولة ${nextRound}: نزلت دفعة جديدة من 8 كروت! 🎉`, 'info');
            }

            return nextRound;
          });

          // Return 8 slots filled with new batch + nulls if fewer than 8
          return [...newBatch, ...Array(8 - dealCount).fill(null)];
        } else {
          // Word bank is completely depleted and board is empty!
          const winner = player.score >= opponent.score ? 'player' : 'opponent';
          showToast('انتهى بنك الكلمات وأفرغت جميع كروت الأرض! انتهاء المباراة 🏁', 'info');
          setTimeout(() => finishGame(winner), 600);
          return updated;
        }
      }

      return updated;
    });

    // 3. Online Multiplayer State Update
    if (onlineRoomCode && onlineRole) {
      const nextTurnRole = onlineRole === 'host' ? 'guest' : 'host';
      const myNewScore = calculatePlayerScore({
        capturedWords: isPlayer ? [...player.capturedWords, wordCard] : player.capturedWords,
        jokersPlayed: isPlayer && isJoker ? [...player.jokersPlayed, shapeCard] : player.jokersPlayed,
      });

      const updatedSlots = [...boardSlots];
      updatedSlots[slotIndex] = null;
      let nextBoardSlots = updatedSlots;
      let nextWordBank = wordBank;

      if (updatedSlots.every((s) => s === null) && wordBank.length > 0) {
        const dealCount = Math.min(8, wordBank.length);
        const newBatch = wordBank.slice(0, dealCount);
        nextWordBank = wordBank.slice(dealCount);
        nextBoardSlots = [...newBatch, ...Array(8 - dealCount).fill(null)];
      }

      updateOnlineGameState(onlineRoomCode, {
        boardSlots: nextBoardSlots,
        wordBank: nextWordBank,
        shapeBank,
        currentTurn: nextTurnRole,
        hostScore: onlineRole === 'host' ? myNewScore : opponent.score,
        guestScore: onlineRole === 'guest' ? myNewScore : opponent.score,
        lastMove: {
          by: onlineRole,
          matchedWordText: wordCard.text,
          shapeLabel: shapeCard.label,
          timestamp: Date.now(),
        },
      });
    }

    // RULE: If Shape Bank OR Word Bank ran out on this match or before, end game immediately!
    if (shapeBank.length === 0 || wordBank.length === 0) {
      const winner = player.score >= opponent.score ? 'player' : 'opponent';
      const reason = shapeBank.length === 0 ? 'بنك الأشكال' : 'بنك الكلمات';
      showToast(`انتهى ${reason}! انتهاء المباراة واحتساب الفائز فوراً 🏁`, 'info');
      setTimeout(() => finishGame(winner), 600);
      return;
    }

    if (gameEndedWinner) {
      const winner = gameEndedWinner;
      showToast(
        winner === 'player'
          ? '🎉 نفد بنك الأشكال وأنهيت كروتك أولاً! أحسنت، لقد فزت بالجولة!'
          : 'انتهت الجولة بفوز الخصم لإنهاء كروته أولاً ونفاد بنك الأشكال!',
        winner === 'player' ? 'success' : 'error'
      );
      setTimeout(() => finishGame(winner), 800);
      return;
    }

    // Check general end game condition
    setTimeout(() => {
      checkGameEndCondition();
    }, 600);

    // Switch turn
    setCurrentTurn(isPlayer ? 'opponent' : 'player');
    setTurnTimer(turnDurationSeconds);
  };

  // Player clicks a Word Card on the board
  const handleWordCardClick = (wordCard: WordCard, slotIndex: number, e: React.MouseEvent) => {
    if (currentTurn !== 'player') {
      showToast('انتظر دورك! الخصم يفكر الآن...', 'info');
      return;
    }

    if (!selectedShapeCardId) {
      showToast('اختر كارت شكل من يدك أولاً للمطابقة! 👇', 'info');
      soundManager.playCardSelect();
      return;
    }

    const selectedShape = player.hand.find((c) => c.id === selectedShapeCardId);
    if (!selectedShape) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const coords = {
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    };

    const isValid = validateMatch(selectedShape, wordCard);

    if (isValid) {
      executeMatch('player', selectedShape, wordCard, slotIndex, coords);
    } else {
      // Mismatch
      soundManager.playMatchError();
      setShakeSlotIndex(slotIndex);
      setTimeout(() => setShakeSlotIndex(null), 600);

      // If Fog of War active in current round, reveal card for 2s then forfeit turn
      if (activeFeatureForCurrentRound === 'fog' && isFogActive) {
        setRevealedMistakeSlotIndex(slotIndex);
        setTimeout(() => setRevealedMistakeSlotIndex(null), 2000);
      }

      const shapeLabelMap: Record<string, string> = {
        noun: 'اسم (مثلث أحمر)',
        nominal_sentence: 'جملة اسمية (مثلث أحمر كبير)',
        verb: 'فعل (دائرة صفراء)',
        verbal_sentence: 'جملة فعلية (دائرة صفراء كبيرة)',
        particle: 'حرف (مربع أزرق)',
      };

      const mistake: MatchMistake = {
        word: wordCard,
        attemptedShape: selectedShape,
        correctCategory: wordCard.category,
        correctShapeName: shapeLabelMap[wordCard.category] || 'شكل صحيح',
        explanation: wordCard.explanation,
        timestamp: Date.now(),
      };

      setMatchMistakes((prev) => [...prev, mistake]);
      showToast('الشكل غير متطابق! مراجعة السبب متاحة بعد المباراة.', 'error');

      // In Fog of War mode, incorrect guess forfeits turn immediately
      if (activeFeatureForCurrentRound === 'fog' && isFogActive) {
        showToast('خطأ في تذكر موقع الكلمة! ينتقل الدور للخصم.', 'info');
        setCurrentTurn('opponent');
        setTurnTimer(turnDurationSeconds);
      }
    }
  };

  // Player manual draw from shape bank:
  // - If player has any regular matching card on board: CANNOT draw (must play the matching card).
  // - Exception: If player has no regular match, but holds King: CAN draw (can preserve King!).
  // - If player has no match at all: CAN draw.
  const handlePlayerDrawCard = () => {
    if (currentTurn !== 'player') {
      showToast('انتظر دورك أولاً!', 'info');
      return;
    }

    const canDraw = canPlayerDrawFromShapeBank(player.hand, boardSlots);
    if (!canDraw) {
      soundManager.playMatchError();
      showToast('لديك كارت شكل مطابق على الأرض! يجب أن تلعب به أولاً ولا يمكنك السحب من البنك إلا في حالة كارت الملك إذا أردت الاحتفاظ به 👑', 'info');
      return;
    }

    if (shapeBank.length === 0) {
      const winner = player.score >= opponent.score ? 'player' : 'opponent';
      showToast('انتهى بنك الأشكال! انتهاء المباراة واحتساب الفائز 🏁', 'info');
      finishGame(winner);
      return;
    }

    soundManager.playCardDraw();
    const [drawnCard, ...restShapes] = shapeBank;
    setShapeBank(restShapes);

    const canMatchGround = activeBoardWords.some((w) => validateMatch(drawnCard, w));

    setPlayer((prev) => ({
      ...prev,
      hand: [...prev.hand, drawnCard],
    }));

    setSelectedShapeCardId(null);

    if (!canMatchGround) {
      showToast(`سحبت: ${drawnCard.label}، ولم يطابق أي كلمة على الأرض! ينتقل الدور للخصم.`, 'info');
      setCurrentTurn('opponent');
      setTurnTimer(turnDurationSeconds);
    } else {
      showToast(`سحبت: ${drawnCard.label}، ويطابق كلمة على الأرض! يمكنك مطابقتها الآن 🎯`, 'success');
      setTurnTimer(turnDurationSeconds);
    }
  };

  // Bot Turn execution with 4 Difficulty Levels
  useEffect(() => {
    // In online matches against real human opponents, disable the bot AI
    if (onlineRoomCode) return;

    if (currentTurn !== 'opponent' || opponent.hand.length === 0 || activeBoardWords.length === 0) return;

    setIsBotThinking(true);
    const thinkingDelay = getBotReactionDelay(botDifficulty);

    const timer = setTimeout(() => {
      setIsBotThinking(false);

      const decision = botSelectMove(opponent.hand, activeBoardWords, botDifficulty);

      if (!decision) {
        // Bot hesitates / skips / draws 1 card
        if (shapeBank.length > 0) {
          const [drawnCard, ...restShapes] = shapeBank;
          setShapeBank(restShapes);

          const matchingIndex = boardSlots.findIndex(
            (w) => w !== null && validateMatch(drawnCard, w)
          );

          if (matchingIndex !== -1 && boardSlots[matchingIndex]) {
            setOpponent((prev) => ({
              ...prev,
              hand: [...prev.hand, drawnCard],
            }));
            showToast(`${opponent.name} سحب كارت ووجد تطابقاً!`, 'info');
            setTimeout(() => {
              executeMatch(
                'opponent',
                drawnCard,
                boardSlots[matchingIndex]!,
                matchingIndex,
                { clientX: window.innerWidth / 2, clientY: 120 }
              );
            }, 500);
            return;
          } else {
            setOpponent((prev) => ({
              ...prev,
              hand: [...prev.hand, drawnCard],
            }));
            showToast(`${opponent.name} سحب كارت ولم يجد تطابقاً، ينتقل الدور إليك!`, 'info');
          }
        } else {
          const winner = player.score >= opponent.score ? 'player' : 'opponent';
          showToast('انتهى بنك الأشكال! انتهاء المباراة واحتساب الفائز 🏁', 'info');
          finishGame(winner);
          return;
        }
        setCurrentTurn('player');
        setTurnTimer(turnDurationSeconds);
        return;
      }

      // If bot made an intentional human-like mistake (Easy/Medium)
      if (decision.isIntentionalMistake) {
        soundManager.playMatchError();
        showToast(`${opponent.name} أخطأ في تقدير نوع الكلمة! ينتقل الدور إليك 🎯`, 'info');
        setCurrentTurn('player');
        setTurnTimer(turnDurationSeconds);
        return;
      }

      // Normal valid bot match
      const targetSlotIndex = boardSlots.findIndex((s) => s?.id === decision.wordCard.id);
      if (targetSlotIndex !== -1) {
        executeMatch('opponent', decision.shapeCard, decision.wordCard, targetSlotIndex, {
          clientX: window.innerWidth / 2,
          clientY: 120,
        });
      } else {
        setCurrentTurn('player');
        setTurnTimer(turnDurationSeconds);
      }
    }, thinkingDelay);

    return () => clearTimeout(timer);
  }, [currentTurn, opponent.hand, boardSlots, onlineRoomCode]);

  // Check Game End Condition
  const checkGameEndCondition = () => {
    if (gameFinished) return;

    // Immediately finish when Shape Bank or Word Bank runs out
    if (shapeBank.length === 0 || wordBank.length === 0) {
      const winner = player.score >= opponent.score ? 'player' : 'opponent';
      const reason = shapeBank.length === 0 ? 'بنك الأشكال' : 'بنك الكلمات';
      showToast(`انتهى ${reason}! انتهاء المباراة واحتساب الفائز فوراً 🏁`, 'info');
      finishGame(winner);
      return;
    }
  };

  // Immediate monitor: If Shape Bank or Word Bank runs out during play, finish match immediately
  useEffect(() => {
    if (!isGameInitialized || gameFinished) return;

    if (shapeBank.length === 0 || wordBank.length === 0) {
      const winner = player.score >= opponent.score ? 'player' : 'opponent';
      const reason = shapeBank.length === 0 ? 'بنك الأشكال' : 'بنك الكلمات';
      showToast(
        winner === 'player'
          ? `🎉 نفد ${reason}! انتهت المباراة وفزت بتفوقك في النقاط (${player.score} مقابل ${opponent.score})!`
          : `🏁 نفد ${reason}! انتهت المباراة بفوز الخصم في النقاط (${opponent.score} مقابل ${player.score}).`,
        winner === 'player' ? 'success' : 'error'
      );
      const timer = setTimeout(() => finishGame(winner), 700);
      return () => clearTimeout(timer);
    }
  }, [isGameInitialized, gameFinished, shapeBank.length, wordBank.length]);

  const finishGame = (forcedWinner?: 'player' | 'opponent') => {
    if (gameFinished) return;
    setGameFinished(true);

    soundManager.playVictoryFanfare();

    let finalPlayerScore = player.score;
    let finalOpponentScore = opponent.score;

    if (forcedWinner === 'player' && finalPlayerScore <= finalOpponentScore) {
      finalPlayerScore = finalOpponentScore + 1;
    } else if (forcedWinner === 'opponent' && finalOpponentScore <= finalPlayerScore) {
      finalOpponentScore = finalPlayerScore + 1;
    }

    const isWin = forcedWinner ? forcedWinner === 'player' : finalPlayerScore >= finalOpponentScore;
    const baseXP = isWin ? 200 : 80;
    const bonusXP = finalPlayerScore * 15;
    const earnedXP = baseXP + bonusXP;

    const finalPlayer = { ...player, score: finalPlayerScore };
    const finalOpponent = { ...opponent, score: finalOpponentScore };

    onGameEnd({
      player: finalPlayer,
      opponent: finalOpponent,
      earnedXP,
      mistakes: matchMistakes,
    });
  };

  // Pass bomb to opponent
  const handlePassBomb = () => {
    if (!activeBomb || activeBomb.holder !== 'player') return;
    soundManager.playCardSelect();
    setActiveBomb({
      ...activeBomb,
      holder: 'opponent',
      timer: 5, // Reduced to 5s for opponent!
    });
    showToast('مررت القنبلة للخصم! أمامه 5 ثوانٍ فقط 💣⚡', 'info');
  };

  // Solve Sudden Death Duel
  const handleSolveDuel = (category: GrammarCategory) => {
    if (!activeDuel || activeDuel.resolved) return;

    const isCorrect = activeDuel.word.category === category;
    if (isCorrect) {
      soundManager.playVictoryFanfare();
      showToast('⚡ فزت بالمبارزة الخاطفة! سرقت كارتين من الخصم 🏆', 'success');
      setPlayer((p) => ({ ...p, score: p.score + 2 }));
      setOpponent((o) => ({ ...o, score: Math.max(0, o.score - 2) }));
      setActiveDuel(null);
    } else {
      soundManager.playMatchError();
      showToast('إجابة خاطئة في المبارزة! فاز الخصم بالسرقة.', 'error');
      setOpponent((o) => ({ ...o, score: o.score + 2 }));
      setPlayer((p) => ({ ...p, score: Math.max(0, p.score - 2) }));
      setActiveDuel(null);
    }
  };

  const timerPercent =
    turnDurationSeconds > 0 ? Math.max(0, Math.min(100, (turnTimer / turnDurationSeconds) * 100)) : 100;

  return (
    <div className="relative w-full h-[100dvh] max-h-[100dvh] flex flex-col justify-between overflow-hidden bg-gradient-to-b from-slate-950 via-purple-950/80 to-slate-950 text-white select-none">
      {/* Particle Explosions & Flying Merging Cards */}
      <ParticleExplosion events={particleEvents} flyingCards={flyingCardEvents} />

      {/* Quick Toast Notification */}
      <AnimatePresence>
        {quickToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className={`fixed top-14 inset-x-0 mx-auto w-fit max-w-sm z-50 px-4 py-2 rounded-2xl shadow-2xl border-2 text-xs font-bold text-center flex items-center gap-2 backdrop-blur-md ${
              quickToast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                : quickToast.type === 'error'
                ? 'bg-red-950/90 border-red-400 text-red-200'
                : 'bg-purple-950/90 border-purple-400 text-purple-200'
            }`}
          >
            <span>{quickToast.type === 'success' ? '✓' : quickToast.type === 'error' ? '⚠️' : 'ℹ️'}</span>
            <span>{quickToast.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SPECIAL EVENT: SUDDEN DEATH DUEL MODAL */}
      <AnimatePresence>
        {activeDuel && activeDuel.active && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-lg"
          >
            <div className="w-full max-w-md bg-gradient-to-b from-amber-950 via-slate-900 to-amber-950 border-3 border-amber-400 rounded-3xl p-5 text-center shadow-2xl space-y-4">
              <div className="flex items-center justify-center gap-2 text-amber-300 font-black text-xl animate-pulse">
                <span>⚡</span>
                <span>المبارزة الخاطفة (Sudden Death Duel)</span>
                <span>⚡</span>
              </div>
              <p className="text-xs text-amber-100">
                أسرع من يحدد نوع الكلمة بالأسفل يسرق كارتين ونقطتين من خصمه!
              </p>

              {/* Giant Duel Word Card */}
              <div className="bg-white rounded-2xl p-5 text-slate-900 shadow-xl border-4 border-amber-300">
                <span className="text-2xl font-black block">{activeDuel.word.text}</span>
                <span className="text-xs text-purple-700 font-bold mt-1 block">
                  {activeDuel.word.subText || '(تلميح)'}
                </span>
              </div>

              {/* Selection options */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSolveDuel('noun')}
                  className="p-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs cursor-pointer shadow"
                >
                  🔺 اسم
                </button>
                <button
                  type="button"
                  onClick={() => handleSolveDuel('verb')}
                  className="p-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer shadow"
                >
                  🟡 فعل
                </button>
                <button
                  type="button"
                  onClick={() => handleSolveDuel('particle')}
                  className="p-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs cursor-pointer shadow"
                >
                  🟦 حرف
                </button>
                <button
                  type="button"
                  onClick={() => handleSolveDuel('nominal_sentence')}
                  className="p-3 rounded-xl bg-red-700 hover:bg-red-600 text-white font-black text-xs cursor-pointer shadow"
                >
                  ▲ جملة اسمية
                </button>
                <button
                  type="button"
                  onClick={() => handleSolveDuel('verbal_sentence')}
                  className="col-span-2 p-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs cursor-pointer shadow"
                >
                  ● جملة فعلية
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP HEADER: OPPONENT BAR & TURN TIMER */}
      <header className="w-full bg-slate-900/90 border-b border-purple-500/30 px-3 py-1.5 shrink-0 z-20 flex items-center justify-between">
        {/* Opponent Info */}
        <div className="flex items-center gap-2.5">
          <div ref={opponentScoreRef} className="relative">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-cyan-900/80 border-2 border-cyan-400 flex items-center justify-center text-xl overflow-hidden shadow">
              {opponent.customAvatarUrl ? (
                <img src={opponent.customAvatarUrl} alt={opponent.name} className="w-full h-full object-cover" />
              ) : (
                <span>{opponent.avatar}</span>
              )}
            </div>
            {isBotThinking && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-500" />
              </span>
            )}
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-white">{opponent.name}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            </div>
            <div className="flex items-center gap-2 text-[10px] text-cyan-300 font-bold">
              <span>النقاط: <strong className="text-white text-xs">{opponent.score}</strong></span>
              <span>• الكروت: {opponent.hand.length}</span>
            </div>
          </div>
        </div>

        {/* Turn Status & Timer Ring */}
        <div className="flex items-center gap-2">
          {/* Round & Active Feature Indicator */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 border border-purple-500/30 text-[10px] sm:text-xs font-black shadow-inner">
            <span className="text-amber-300">الجولة {currentRound}</span>
            {activeFeatureForCurrentRound && (
              <>
                <span className="text-slate-600">•</span>
                <span className="text-cyan-300">
                  {activeFeatureForCurrentRound === 'bomb' && '💣 القنبلة'}
                  {activeFeatureForCurrentRound === 'fog' && '🌫️ الضباب'}
                  {activeFeatureForCurrentRound === 'duel' && '⚡ المبارزة'}
                </span>
              </>
            )}
          </div>

          {turnDurationSeconds > 0 && (
            <div className="relative w-8 h-8 flex items-center justify-center">
              <svg className="w-8 h-8 -rotate-90">
                <circle cx="16" cy="16" r="13" stroke="#334155" strokeWidth="2.5" fill="none" />
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  stroke={currentTurn === 'player' ? '#8B5CF6' : '#06B6D4'}
                  strokeWidth="2.5"
                  fill="none"
                  strokeDasharray="82"
                  strokeDashoffset={82 - (82 * timerPercent) / 100}
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>
              <span className="absolute text-[10px] font-black text-white">{turnTimer}s</span>
            </div>
          )}
          <div className="text-right">
            <span className="text-[11px] block font-black text-amber-300">
              {currentTurn === 'player' ? '👉 دورك الآن!' : '⌛ دور الخصم...'}
            </span>
          </div>
        </div>

        {/* Header Actions: Settings & Exit */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center text-sm font-bold border border-slate-700 cursor-pointer"
            title="الإعدادات"
          >
            ⚙️
          </button>
          <button
            type="button"
            onClick={() => {
              if (onlineRoomCode && onlineRole) {
                forfeitOnlineMatch(onlineRoomCode, onlineRole, 'انسحب اللاعب من المباراة.');
              }
              onExitGame();
            }}
            className="w-8 h-8 rounded-xl bg-red-950/60 hover:bg-red-900 border border-red-700/60 text-red-300 flex items-center justify-center text-sm font-bold cursor-pointer"
            title="إنهاء المباراة والانسحاب"
          >
            ✕
          </button>
        </div>
      </header>

      {/* SPECIAL ACTIVE BOMB BANNER */}
      {activeBomb && (
        <div className="bg-red-600/90 text-white px-4 py-1.5 text-xs font-black flex items-center justify-between border-b border-red-400 z-30">
          <div className="flex items-center gap-2">
            <span className="text-lg animate-bounce">💣</span>
            <span>القنبلة الموقوتة: ({activeBomb.timer} ثوانٍ متبقية!)</span>
            <span>بيد: {activeBomb.holder === 'player' ? 'أنت' : opponent.name}</span>
          </div>
          {activeBomb.holder === 'player' && (
            <button
              type="button"
              onClick={handlePassBomb}
              className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black rounded-lg cursor-pointer shadow"
            >
              مرر للخصم (5ث) ➔
            </button>
          )}
        </div>
      )}

      {/* FOG OF WAR COUNTDOWN BANNER */}
      {activeFeatureForCurrentRound === 'fog' && fogRevealCountdown > 0 && (
        <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-800 text-white px-4 py-1.5 text-xs font-black text-center border-b border-indigo-400 z-30 shadow-lg animate-pulse flex items-center justify-center gap-2">
          <span>🌫️ ضباب الذاكرة (الجولة {currentRound}): احفظ مواقع الكلمات قبل أن تنقلب!</span>
          <span className="bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full text-[11px] font-black">
            ⏳ {fogRevealCountdown} ثوانٍ
          </span>
        </div>
      )}

      {/* MIDDLE SECTION: FULL VIEWPORT-FITTED PLAYING FIELD (Banks + 8 Ground Slots) */}
      <main className="flex-1 flex flex-col justify-center px-2 sm:px-4 py-1 max-w-5xl mx-auto w-full overflow-hidden">
        {/* Top Mini status info */}
        <div className="flex items-center justify-between px-1 mb-1 text-[10px] sm:text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <span className="text-purple-300 font-bold">بنك الأشكال ({shapeBank.length})</span>
            <span className="text-slate-600">•</span>
            <span className="text-cyan-300 font-bold">بنك الكلمات ({wordBank.length})</span>
          </div>
          <div>
            {selectedShapeCardId ? (
              <span className="text-emerald-400 font-bold animate-pulse">
                ✓ تم تحديد كارت شكل، انقر الكلمة المطابقة له على الأرض!
              </span>
            ) : (
              <span>اختر شكلاً من يدك بالأسفل 👇</span>
            )}
          </div>
        </div>

        {/* Board Container: Side Banks + Center 8 Word Cards Grid (2 rows x 4 cols) */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 flex-1 content-center">
          {/* Right Deck: Shape Bank */}
          <div className="shrink-0 flex flex-col items-center">
            <CardBankDeckView
              type="shape"
              remainingCount={shapeBank.length}
              canDraw={currentTurn === 'player' && !playerHasValidMatch}
              onDraw={handlePlayerDrawCard}
            />
          </div>

          {/* Center: EXACTLY 8 SLOTS (Empty slots remain empty until batch refresh!) */}
          <div className="grid grid-cols-4 gap-1 sm:gap-2 flex-1 max-h-full">
            {boardSlots.map((word, idx) => {
              const isShaking = shakeSlotIndex === idx;

              if (!word) {
                // Empty Slot Placeholder: indicates slot was collected!
                return (
                  <div
                    key={`empty_slot_${idx}`}
                    className="w-full h-18 sm:h-22 md:h-24 rounded-xl border-2 border-dashed border-purple-500/20 bg-slate-900/30 flex flex-col items-center justify-center text-slate-600 p-1 sm:p-2 text-center"
                  >
                    <span className="text-base sm:text-lg opacity-40">🎴</span>
                    <span className="text-[8px] sm:text-[9px] font-bold mt-0.5 text-slate-500">خانة مفرغة</span>
                  </div>
                );
              }


              // Check if Fog of War hides this card (strictly only during fog round and after countdown)
              const isHiddenByFog =
                activeFeatureForCurrentRound === 'fog' && isFogActive && revealedMistakeSlotIndex !== idx;

              return (
                <motion.div
                  key={word.id}
                  animate={isShaking ? { x: [-6, 6, -4, 4, 0] } : {}}
                  transition={{ duration: 0.4 }}
                  className="w-full"
                >
                  {isHiddenByFog ? (
                    // Face-down Mystery Fog Card
                    <motion.button
                      type="button"
                      whileHover={currentTurn === 'player' ? { scale: 1.04 } : {}}
                      whileTap={currentTurn === 'player' ? { scale: 0.96 } : {}}
                      onClick={(e: React.MouseEvent) => handleWordCardClick(word, idx, e)}
                      disabled={currentTurn !== 'player'}
                      className="w-full h-20 sm:h-24 md:h-26 rounded-xl bg-gradient-to-tr from-indigo-900 via-purple-900 to-indigo-950 border-2 border-indigo-400 text-white flex flex-col items-center justify-center p-2 shadow-lg cursor-pointer"
                    >
                      <span className="text-xl sm:text-2xl animate-pulse">❓</span>
                      <span className="text-[9px] font-black text-indigo-200 mt-1">كارت مخفي</span>
                      <span className="text-[8px] text-indigo-300/70">طابق من الذاكرة</span>
                    </motion.button>
                  ) : (
                    <WordCardView
                      card={word}
                      isTargetable={currentTurn === 'player'}
                      onClick={(e: React.MouseEvent) => handleWordCardClick(word, idx, e)}
                      disabled={currentTurn !== 'player'}
                    />
                  )}
                </motion.div>
              );
            })}
          </div>

          {/* Left Deck: Word Bank */}
          <div className="shrink-0 flex flex-col items-center">
            <CardBankDeckView
              type="word"
              remainingCount={wordBank.length}
            />
          </div>
        </div>
      </main>

      {/* BOTTOM SECTION: PLAYER HAND & HUD */}
      <footer className="w-full bg-slate-900/95 border-t border-purple-500/40 p-2 sm:p-2.5 shrink-0 z-20 backdrop-blur-md">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          {/* Player info & Score pile */}
          <div className="flex items-center justify-between w-full sm:w-auto gap-3">
            <div className="flex items-center gap-2">
              <div
                ref={playerScoreRef}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-purple-900/90 border-2 border-purple-400 flex items-center justify-center text-xl overflow-hidden shadow"
              >
                {player.customAvatarUrl ? (
                  <img src={player.customAvatarUrl} alt={player.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{player.avatar}</span>
                )}
              </div>
              <div className="text-right">
                <span className="text-xs font-black text-white block">{player.name}</span>
                <span className="text-[10px] text-amber-300 font-bold">
                  النقاط: <strong className="text-white text-xs">{player.score}</strong>
                </span>
              </div>
            </div>

            {/* Hand Counter */}
            <div className="bg-purple-950/80 px-2.5 py-1 rounded-xl border border-purple-500/40 text-[10px] font-bold text-purple-200">
              في يدك: {player.hand.length} كروت
            </div>
          </div>

          {/* Cards in Hand Row (Responsive & No-clipping elevation) */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 overflow-x-auto overflow-y-visible no-scrollbar py-2 sm:py-2.5 relative z-20">
            {player.hand.map((shape) => (
              <ShapeCardView
                key={shape.id}
                card={shape}
                isSelected={selectedShapeCardId === shape.id}
                isPlayable={currentTurn === 'player'}
                onClick={() => {
                  soundManager.playCardSelect();
                  setSelectedShapeCardId((prev) => (prev === shape.id ? null : shape.id));
                }}
                disabled={currentTurn !== 'player'}
                size="md"
              />
            ))}
          </div>

          {/* Manual Draw Button */}
          <div className="flex items-center gap-2">
            {(() => {
              const canDraw = canPlayerDrawFromShapeBank(player.hand, boardSlots);
              const holdsKing = player.hand.some((s) => s.shape === 'king');
              const isKingPreserveDraw = canDraw && holdsKing;

              return (
                <button
                  type="button"
                  onClick={handlePlayerDrawCard}
                  disabled={currentTurn !== 'player' || !canDraw || shapeBank.length === 0}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 select-none ${
                    canDraw && currentTurn === 'player' && shapeBank.length > 0
                      ? isKingPreserveDraw
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-500 hover:to-yellow-400 text-slate-950 font-black ring-2 ring-amber-300 shadow-lg cursor-pointer animate-pulse'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black ring-2 ring-amber-300 shadow cursor-pointer'
                      : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                  }`}
                  title={
                    !canDraw
                      ? 'لا يمكنك السحب لأن لديك كارت شكل يطابق كلمة على الأرض!'
                      : isKingPreserveDraw
                      ? 'يمكنك الاحتفاظ بكارت الملك والسحب من البنك بدلاً من اللعب به الآن'
                      : 'اسحب كارت من بنك الأشكال'
                  }
                >
                  <span>{isKingPreserveDraw ? '👑' : '🔷'}</span>
                  <span>{isKingPreserveDraw ? 'احتفظ بالملك واسحب' : 'اسحب كارت'}</span>
                </button>
              );
            })()}
          </div>
        </div>
      </footer>
    </div>
  );
};
