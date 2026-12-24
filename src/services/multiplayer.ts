/**
 * Online multiplayer REST client (server-authoritative rooms + matchmaking).
 * Replaces the previous Firestore client-authoritative rooms.
 */

import { apiRequest, ApiError } from '../api/client';
import { MatchSnapshot } from '../game/types';

export interface RoomPlayer {
  id: string;
  name: string;
  avatar: string;
  level: number;
}

export interface RoomInfo {
  code: string;
  status: 'waiting' | 'playing' | 'finished' | 'forfeited' | 'cancelled';
  expiresAt: number;
  host: RoomPlayer;
  guest: RoomPlayer | null;
  winnerRole?: 'host' | 'guest' | null;
  forfeitBy?: 'host' | 'guest' | null;
  cancelReason?: string | null;
  remainingMs: number;
}

export interface RoomStateResponse {
  success: boolean;
  status: RoomInfo['status'];
  role: 'host' | 'guest';
  room: RoomInfo;
  state?: MatchSnapshot;
  rewards?: any;
}

function toResult<T>(err: unknown, fallback: string): { success: false; error: string; code?: string } {
  if (err instanceof ApiError) return { success: false, error: err.message || fallback, code: err.code };
  return { success: false, error: fallback };
}

export async function createOnlineRoom(): Promise<{
  success: boolean;
  roomCode?: string;
  expiresAt?: number;
  state?: MatchSnapshot;
  user?: any;
  error?: string;
  code?: string;
}> {
  try {
    const json = await apiRequest('/api/online/rooms', { method: 'POST', body: '{}' });
    return { success: true, roomCode: json.roomCode, expiresAt: json.expiresAt, state: json.state, user: json.user };
  } catch (err) {
    return toResult(err, 'تعذر إنشاء الغرفة حالياً.');
  }
}

export async function joinOnlineRoom(code: string): Promise<{
  success: boolean;
  roomCode?: string;
  role?: 'guest';
  room?: RoomInfo;
  state?: MatchSnapshot;
  error?: string;
  code?: string;
}> {
  try {
    const json = await apiRequest(`/api/online/rooms/${encodeURIComponent(code.trim())}/join`, {
      method: 'POST',
      body: '{}',
    });
    return { success: true, roomCode: json.roomCode, role: json.role, room: json.room, state: json.state };
  } catch (err) {
    return toResult(err, 'رمز الغرفة غير صحيح أو أن الغرفة غير متاحة.');
  }
}

export async function getOnlineRoomState(code: string): Promise<RoomStateResponse> {
  return apiRequest<RoomStateResponse>(`/api/online/rooms/${encodeURIComponent(code.trim())}/state`);
}

export async function cancelOnlineRoom(code: string, reason?: string): Promise<void> {
  try {
    await apiRequest(`/api/online/rooms/${encodeURIComponent(code.trim())}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  } catch {
    // Room may already be expired/cancelled.
  }
}

export async function forfeitOnlineMatch(code: string): Promise<RoomStateResponse | null> {
  try {
    return await apiRequest<RoomStateResponse>(`/api/online/rooms/${encodeURIComponent(code.trim())}/forfeit`, {
      method: 'POST',
      body: '{}',
    });
  } catch {
    return null;
  }
}

export async function findOnlineMatch(): Promise<{
  success: boolean;
  matched?: boolean;
  roomCode?: string;
  role?: 'host' | 'guest';
  room?: RoomInfo;
  state?: MatchSnapshot;
  error?: string;
}> {
  try {
    const json = await apiRequest('/api/online/queue', { method: 'POST', body: '{}' });
    return { success: true, matched: !!json.matched, roomCode: json.roomCode, role: json.role, room: json.room, state: json.state };
  } catch (err) {
    return toResult(err, 'تعذر البحث عن لاعبين حالياً.');
  }
}

export async function getQueueStatus(): Promise<{
  success: boolean;
  status?: 'idle' | 'waiting' | 'matched';
  roomCode?: string;
  role?: 'host' | 'guest';
  room?: RoomInfo;
  state?: MatchSnapshot;
  error?: string;
}> {
  try {
    const json = await apiRequest('/api/online/queue/status');
    return { success: true, status: json.status, roomCode: json.roomCode, role: json.role, room: json.room, state: json.state };
  } catch (err) {
    return toResult(err, 'تعذر الاستعلام عن حالة البحث.');
  }
}

export async function cancelOnlineMatchmaking(): Promise<void> {
  try {
    await apiRequest('/api/online/queue', { method: 'DELETE' });
  } catch {
    // ignore
  }
}
