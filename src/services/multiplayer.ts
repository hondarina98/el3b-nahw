/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  where,
  limit,
  getDocs,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { UserProfile, ShapeCard, WordCard } from '../game/types';
import { generateWordDeck, generateShapeDeck } from '../game/rules';

export interface OnlineRoomData {
  code: string;
  createdAt: number;
  expiresAt: number;
  status: 'waiting' | 'playing' | 'cancelled' | 'finished' | 'forfeited';
  cancelReason?: string;
  forfeitBy?: 'host' | 'guest';
  winner?: 'host' | 'guest';
  host: {
    id: string;
    name: string;
    avatar: string;
    level: number;
    lastSeen: number;
  };
  guest: {
    id: string;
    name: string;
    avatar: string;
    level: number;
    lastSeen: number;
  } | null;
  gameState: {
    boardSlots: (WordCard | null)[];
    wordBank: WordCard[];
    shapeBank: ShapeCard[];
    hostHand: ShapeCard[];
    guestHand: ShapeCard[];
    currentTurn: 'host' | 'guest';
    hostScore: number;
    guestScore: number;
    hostCapturedCount: number;
    guestCapturedCount: number;
    currentRound: number;
    activeFeature: 'bomb' | 'fog' | 'duel';
    lastMove?: {
      by: 'host' | 'guest';
      matchedWordText: string;
      shapeLabel: string;
      timestamp: number;
    } | null;
    roundMatchCount: number;
  };
}

export const ROOM_EXPIRATION_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Creates an online multiplayer room in Firestore
 */
export async function createOnlineRoom(
  hostProfile: UserProfile
): Promise<{ success: boolean; roomCode?: string; hostHand?: ShapeCard[]; error?: string }> {
  try {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    const fullWordDeck = generateWordDeck('large'); // 60 cards
    const fullShapeDeck = generateShapeDeck('large'); // 60 cards

    // Initial 8 cards on the board
    const initialBoard = fullWordDeck.slice(0, 8);
    const remainingWordBank = fullWordDeck.slice(8);

    // Initial hands (4 shapes each)
    const hostHand = fullShapeDeck.slice(0, 4);
    const guestHand = fullShapeDeck.slice(4, 8);
    const remainingShapeBank = fullShapeDeck.slice(8);

    const roomDocRef = doc(db, 'rooms', code);

    const roomData: OnlineRoomData = {
      code,
      createdAt: Date.now(),
      expiresAt: Date.now() + ROOM_EXPIRATION_MS,
      status: 'waiting',
      host: {
        id: hostProfile.id,
        name: hostProfile.name || hostProfile.username,
        avatar: hostProfile.avatar,
        level: hostProfile.level,
        lastSeen: Date.now(),
      },
      guest: null,
      gameState: {
        boardSlots: initialBoard,
        wordBank: remainingWordBank,
        shapeBank: remainingShapeBank,
        hostHand,
        guestHand,
        currentTurn: 'host',
        hostScore: 0,
        guestScore: 0,
        hostCapturedCount: 0,
        guestCapturedCount: 0,
        currentRound: 1,
        activeFeature: 'bomb',
        lastMove: null,
        roundMatchCount: 0,
      },
    };

    await setDoc(roomDocRef, roomData);
    return { success: true, roomCode: code, hostHand };
  } catch (error) {
    console.error('Error creating online room in Firestore:', error);
    return { success: false, error: 'تعذر إنشاء الغرفة في السيرفر. تحقق من اتصال الإنترنت.' };
  }
}

/**
 * Joins an online room using 4-digit code
 */
export async function joinOnlineRoom(
  code: string,
  guestProfile: UserProfile
): Promise<{ success: boolean; roomData?: OnlineRoomData; error?: string }> {
  try {
    const cleanCode = code.trim();
    const roomDocRef = doc(db, 'rooms', cleanCode);
    const snap = await getDoc(roomDocRef);

    if (!snap.exists()) {
      return { success: false, error: 'رمز الغرفة غير موجود. يرجى التأكد من الرمز والمحاولة ثانية.' };
    }

    const data = snap.data() as OnlineRoomData;

    // Check expiration
    if (Date.now() > data.expiresAt || data.status === 'cancelled') {
      return { success: false, error: 'انتهت صلاحية رمز هذه الغرفة (مرور 5 دقائق). اطلب من المضيف إنشاء غرفة جديدة.' };
    }

    if (data.status === 'playing' && data.guest && data.guest.id !== guestProfile.id) {
      return { success: false, error: 'الغرفة ممتلئة بالفعل بلاعبين آخرين.' };
    }

    // Join room & switch status to playing
    const updatedGuest = {
      id: guestProfile.id,
      name: guestProfile.name || guestProfile.username,
      avatar: guestProfile.avatar,
      level: guestProfile.level,
      lastSeen: Date.now(),
    };

    await updateDoc(roomDocRef, {
      status: 'playing',
      guest: updatedGuest,
      'host.lastSeen': Date.now(),
    });

    return {
      success: true,
      roomData: {
        ...data,
        status: 'playing',
        guest: updatedGuest,
      },
    };
  } catch (error) {
    console.error('Error joining room in Firestore:', error);
    return { success: false, error: 'تعذر الاتصال بالغرفة. تحقق من اتصال الإنترنت.' };
  }
}

/**
 * Cancels and closes an online room (before start or on peaceful exit)
 */
export async function cancelOnlineRoom(code: string, reason: string = 'تم إلغاء الغرفة'): Promise<void> {
  try {
    const roomDocRef = doc(db, 'rooms', code);
    await updateDoc(roomDocRef, {
      status: 'cancelled',
      cancelReason: reason,
    });
  } catch (error) {
    console.error('Error cancelling room:', error);
  }
}

/**
 * Automatic Forfeit (الانسحاب التلقائي) when a player disconnects or quits mid-match
 */
export async function forfeitOnlineMatch(
  code: string,
  byRole: 'host' | 'guest',
  reason: string = 'انسحب اللاعب من المباراة'
): Promise<void> {
  try {
    const roomDocRef = doc(db, 'rooms', code);
    const winnerRole = byRole === 'host' ? 'guest' : 'host';
    await updateDoc(roomDocRef, {
      status: 'forfeited',
      forfeitBy: byRole,
      winner: winnerRole,
      cancelReason: reason,
    });
  } catch (error) {
    console.error('Error registering forfeit in Firestore:', error);
  }
}

/**
 * Real-time listener for room state changes
 */
export function subscribeToOnlineRoom(
  code: string,
  onUpdate: (data: OnlineRoomData | null) => void,
  onError?: (err: Error) => void
): () => void {
  const roomDocRef = doc(db, 'rooms', code);
  return onSnapshot(
    roomDocRef,
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as OnlineRoomData);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.error('Snapshot room error:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Updates player heartbeat to detect active connection
 */
export async function sendRoomHeartbeat(code: string, role: 'host' | 'guest'): Promise<void> {
  try {
    const roomDocRef = doc(db, 'rooms', code);
    const field = role === 'host' ? 'host.lastSeen' : 'guest.lastSeen';
    await updateDoc(roomDocRef, {
      [field]: Date.now(),
    });
  } catch {
    // Ignore heartbeat drop
  }
}

/**
 * Synchronizes a move or board update to Firestore
 */
export async function updateOnlineGameState(
  code: string,
  newGameState: Partial<OnlineRoomData['gameState']>
): Promise<void> {
  try {
    const roomDocRef = doc(db, 'rooms', code);
    await updateDoc(roomDocRef, {
      gameState: newGameState,
    });
  } catch (error) {
    console.error('Failed to update online game state in Firestore:', error);
  }
}

// -------------------------------------------------------------
// REAL-TIME 1v1 MATCHMAKING QUEUE (البحث الحي عن لاعبين حقيقيين)
// -------------------------------------------------------------

export interface QueuePlayer {
  userId: string;
  name: string;
  avatar: string;
  level: number;
  status: 'waiting' | 'matched';
  matchedRoomCode?: string;
  role?: 'host' | 'guest';
  timestamp: number;
}

/**
 * Starts real online matchmaking search against other active players.
 * If another player is already waiting in queue -> match with them into a new room immediately!
 * If not -> enqueue and listen for incoming challenger.
 */
export async function startOnlineMatchmaking(
  userProfile: UserProfile,
  onMatched: (roomData: OnlineRoomData, role: 'host' | 'guest') => void,
  onError?: (err: string) => void
): Promise<() => void> {
  const userId = userProfile.id;
  const queueCol = collection(db, 'matchmaking_queue');

  try {
    // 1. Look for any active waiting challenger in the queue (within last 60s)
    const cutoffTime = Date.now() - 60000;
    const q = query(queueCol, where('status', '==', 'waiting'), limit(5));
    const snapshot = await getDocs(q);

    let foundChallengerDoc: any = null;
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as QueuePlayer;
      if (data.userId !== userId && data.timestamp > cutoffTime && !foundChallengerDoc) {
        foundChallengerDoc = docSnap;
      }
    });

    if (foundChallengerDoc) {
      // Challenger found! We create the room, invite challenger as host, and we join as guest
      const challengerData = foundChallengerDoc.data() as QueuePlayer;
      const challengerProfile: UserProfile = {
        id: challengerData.userId,
        name: challengerData.name,
        username: challengerData.name,
        email: '',
        avatar: challengerData.avatar,
        avatarFrame: 'إطار الأبطال',
        level: challengerData.level,
        xp: 0,
        xpForNextLevel: 150,
        stats: {} as any,
        achievements: [],
        dailyChallenge: {} as any,
        unlockedFrames: [],
        coins: 500,
        energy: {
          current: 5,
          max: 5,
          lastRechargeTime: Date.now(),
        },
        unlockedSkins: [],
        isPremium: false,
        seasonPassTier: 1,
        seasonPassPremium: false,
        loginStreak: 1,
      };

      const roomRes = await createOnlineRoom(challengerProfile);
      if (roomRes.success && roomRes.roomCode) {
        // Automatically join the newly created room as guest
        const joinRes = await joinOnlineRoom(roomRes.roomCode, userProfile);
        if (joinRes.success && joinRes.roomData) {
          // Notify the waiting challenger via their queue doc
          await updateDoc(doc(db, 'matchmaking_queue', challengerData.userId), {
            status: 'matched',
            matchedRoomCode: roomRes.roomCode,
            role: 'host',
          });

          // Clean up our own queue entry if any
          try {
            await deleteDoc(doc(db, 'matchmaking_queue', userId));
          } catch {
            // Ignore
          }

          onMatched(joinRes.roomData, 'guest');
          return () => {};
        }
      }
    }

    // 2. If no challenger is currently waiting, enqueue ourselves and listen
    const myQueueDocRef = doc(db, 'matchmaking_queue', userId);
    await setDoc(myQueueDocRef, {
      userId,
      name: userProfile.name || userProfile.username,
      avatar: userProfile.avatar,
      level: userProfile.level,
      status: 'waiting',
      timestamp: Date.now(),
    });

    // Listen to our queue document for when an incoming player pairs with us
    const unsubscribe = onSnapshot(myQueueDocRef, async (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as QueuePlayer;
      if (data.status === 'matched' && data.matchedRoomCode) {
        // Fetch room
        const roomDocRef = doc(db, 'rooms', data.matchedRoomCode);
        const roomSnap = await getDoc(roomDocRef);
        if (roomSnap.exists()) {
          const roomData = roomSnap.data() as OnlineRoomData;
          // Delete our queue entry
          try {
            await deleteDoc(myQueueDocRef);
          } catch {
            // Ignore
          }
          onMatched(roomData, data.role || 'host');
        }
      }
    });

    return () => {
      unsubscribe();
      deleteDoc(myQueueDocRef).catch(() => {});
    };
  } catch (error) {
    console.error('Matchmaking error in Firestore:', error);
    if (onError) onError('تعذر البحث عن لاعبين. تأكد من اتصال الإنترنت.');
    return () => {};
  }
}

/**
 * Cancels searching in matchmaking queue
 */
export async function cancelOnlineMatchmaking(userId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchmaking_queue', userId));
  } catch {
    // Ignore
  }
}
