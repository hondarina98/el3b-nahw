/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Single source of truth for learning content lives in `shared/content.mjs`
 * so the Express server, the React client and the tests use identical data.
 */

import {
  WORD_BANK_MASTER as SHARED_WORD_BANK,
  SHAPE_CARDS_DEFINITIONS as SHARED_SHAPES,
  CARTOON_AVATARS as SHARED_AVATARS,
  INITIAL_ACHIEVEMENTS as SHARED_ACHIEVEMENTS,
  DAILY_CHALLENGES_POOL as SHARED_DAILY_POOL,
  CATEGORY_META as SHARED_CATEGORY_META,
  LEARNING_MODULES as SHARED_LEARNING_MODULES,
  SEASON_TIERS as SHARED_SEASON_TIERS,
  SHOP_ITEMS as SHARED_SHOP_ITEMS,
  BOT_PROFILES as SHARED_BOT_PROFILES,
} from '../../shared/content.mjs';

import { WordCard, ShapeCard, Achievement, DailyChallenge } from './types';

export const WORD_BANK_MASTER = SHARED_WORD_BANK as Omit<WordCard, 'id'>[];
export const SHAPE_CARDS_DEFINITIONS = SHARED_SHAPES as Array<{
  shape: ShapeCard['shape'];
  label: string;
  shortLabel?: string;
  color: string;
  desc: string;
  bonusPoints?: number;
  usesLeft?: number;
}>;
export const CARTOON_AVATARS = SHARED_AVATARS as Array<{ id: string; name: string; emoji: string; color: string }>;
export const INITIAL_ACHIEVEMENTS = SHARED_ACHIEVEMENTS as Achievement[];
export const DAILY_CHALLENGES_POOL = SHARED_DAILY_POOL as Omit<
  DailyChallenge,
  'id' | 'dateKey' | 'currentCount' | 'completed'
>[];

export interface CategoryMeta {
  id: WordCard['category'];
  label: string;
  shape: ShapeCard['shape'];
  shapeLabel: string;
  rule: string;
  examples: string[];
  tip: string;
  color: string;
}
export const CATEGORY_META = SHARED_CATEGORY_META as CategoryMeta[];
export const LEARNING_MODULES = SHARED_LEARNING_MODULES as CategoryMeta[];

export interface SeasonReward {
  title: string;
  icon: string;
  amount?: number;
  type: 'coins' | 'energy' | 'frame' | 'skin';
  itemId?: string;
}
export interface SeasonTier {
  tier: number;
  xpRequired: number;
  freeReward: SeasonReward;
  premiumReward: SeasonReward;
}
export const SEASON_TIERS = SHARED_SEASON_TIERS as SeasonTier[];

export interface ShopItem {
  id: string;
  title: string;
  description: string;
  category: 'coins' | 'energy' | 'season_pass' | 'vip' | 'skins' | 'frames';
  icon: string;
  priceEGP?: number;
  coinPrice?: number;
  badge?: string;
  coinOnly?: boolean;
  active: boolean;
  grants?: Record<string, unknown>;
}
export const SHOP_ITEMS = SHARED_SHOP_ITEMS as ShopItem[];

export const BOT_PROFILES = SHARED_BOT_PROFILES as Record<
  'easy' | 'medium' | 'hard' | 'legendary',
  { name: string; avatar: string; level: number; title: string }
>;
