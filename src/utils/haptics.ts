/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { soundManager } from './sound';

export type HapticType = 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error';

/**
 * Universal Haptic Feedback utility
 * Interacts with navigator.vibrate while checking soundManager.hapticsEnabled
 */
export function triggerHaptic(type: HapticType = 'light'): void {
  switch (type) {
    case 'light':
    case 'selection':
      soundManager.triggerHaptic(15);
      break;
    case 'medium':
      soundManager.triggerHaptic(30);
      break;
    case 'heavy':
      soundManager.triggerHaptic(60);
      break;
    case 'success':
      soundManager.triggerHaptic([30, 40, 50, 100]);
      break;
    case 'warning':
      soundManager.triggerHaptic([40, 30, 40]);
      break;
    case 'error':
      soundManager.triggerHaptic([60, 40, 60]);
      break;
    default:
      soundManager.triggerHaptic(20);
      break;
  }
}
