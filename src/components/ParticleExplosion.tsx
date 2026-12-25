/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export interface ParticleEffectEvent {
  id: string;
  x: number;
  y: number;
  color: string;
  text?: string;
  isJoker?: boolean;
}

export interface FlyingCardEvent {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  label: string;
  color: string;
}

interface ParticleExplosionProps {
  events: ParticleEffectEvent[];
  flyingCards: FlyingCardEvent[];
  reduceMotion?: boolean;
}

interface ParticleDatum {
  id: string;
  targetX: number;
  targetY: number;
  size: number;
  icon: string;
  rot: number;
  delay: number;
  duration: number;
}

const ICONS = ['✨', '⭐', '🔺', '🟡', '🟦', '💫', '🎉', '👑'];

/** Deterministic pseudo-random generator seeded by string id so renders never flicker. */
function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildParticles(evt: ParticleEffectEvent): ParticleDatum[] {
  const rng = mulberry32(hashSeed(evt.id));
  const particleCount = evt.isJoker ? 32 : 24;
  return Array.from({ length: particleCount }).map((_, i) => {
    const angle = (i / particleCount) * 2 * Math.PI + (rng() * 0.4 - 0.2);
    const dist = (evt.isJoker ? 120 : 80) + rng() * 80;
    return {
      id: `${evt.id}_p_${i}`,
      targetX: Math.cos(angle) * dist,
      targetY: Math.sin(angle) * dist,
      size: 6 + rng() * 10,
      icon: ICONS[i % ICONS.length],
      rot: rng() * 720 - 360,
      delay: rng() * 0.05,
      duration: 0.85 + rng() * 0.3,
    };
  });
}

function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    setPrefersReduced(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return prefersReduced;
}

const ParticleBurst: React.FC<{ evt: ParticleEffectEvent }> = React.memo(({ evt }) => {
  const particles = useMemo(() => buildParticles(evt), [evt.id, evt.isJoker]);

  return (
    <React.Fragment>
      {/* Radial shockwave pulse */}
      <motion.div
        initial={{ opacity: 0.8, scale: 0.2 }}
        animate={{ opacity: 0, scale: 3.5 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.75, ease: 'easeOut' }}
        style={{
          position: 'absolute',
          left: evt.x,
          top: evt.y,
          width: 60,
          height: 60,
          marginLeft: -30,
          marginTop: -30,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${evt.color}88 0%, rgba(255,255,255,0) 70%)`,
        }}
      />

      {/* Floating Success Toast / Text */}
      {evt.text && (
        <motion.div
          initial={{ opacity: 0, y: evt.y - 10, scale: 0.5, x: evt.x }}
          animate={{
            opacity: [0, 1, 1, 0],
            y: evt.y - 80,
            scale: [0.6, 1.25, 1.1, 0.9],
          }}
          transition={{ duration: 1.1, ease: 'backOut' }}
          className="absolute -translate-x-1/2 font-black text-xl md:text-2xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] px-4 py-1.5 rounded-full border-2 text-white flex items-center gap-1.5 shadow-2xl z-50 whitespace-nowrap"
          style={{
            backgroundColor: evt.color,
            borderColor: '#ffffff',
          }}
        >
          {evt.isJoker && <span className="text-2xl">👑</span>}
          <span>{evt.text}</span>
        </motion.div>
      )}

      {/* Deterministic Particles */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          initial={{
            opacity: 1,
            scale: 0.2,
            x: evt.x,
            y: evt.y,
            rotate: 0,
          }}
          animate={{
            opacity: [1, 1, 0],
            scale: [0.3, 1.3, 0],
            x: evt.x + p.targetX,
            y: evt.y + p.targetY,
            rotate: p.rot,
          }}
          transition={{
            duration: p.duration,
            ease: [0.25, 1, 0.5, 1],
            delay: p.delay,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center font-bold select-none"
          style={{
            fontSize: `${p.size}px`,
            filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))',
          }}
        >
          {p.icon}
        </motion.div>
      ))}
    </React.Fragment>
  );
});
ParticleBurst.displayName = 'ParticleBurst';

export const ParticleExplosion: React.FC<ParticleExplosionProps> = ({
  events,
  flyingCards,
  reduceMotion = false,
}) => {
  const systemReduced = usePrefersReducedMotion();
  if (reduceMotion || systemReduced) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {/* Particle Explosions */}
      <AnimatePresence>
        {events.map((evt) => (
          <ParticleBurst key={evt.id} evt={evt} />
        ))}
      </AnimatePresence>

      {/* Card Merging Flying Animation */}
      <AnimatePresence>
        {flyingCards.map((card) => (
          <motion.div
            key={card.id}
            initial={{
              x: card.startX,
              y: card.startY,
              scale: 1,
              rotate: 0,
              opacity: 1,
            }}
            animate={{
              x: card.targetX,
              y: card.targetY,
              scale: [1, 1.15, 0.45],
              rotate: [0, -12, 18],
              opacity: [1, 1, 0.9],
            }}
            exit={{ opacity: 0, scale: 0.2 }}
            transition={{
              duration: 0.65,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-20 h-28 rounded-xl bg-white text-slate-800 shadow-2xl border-4 flex flex-col items-center justify-center p-2 font-bold pointer-events-none z-40"
            style={{
              borderColor: card.color,
              boxShadow: `0 10px 25px -5px ${card.color}88`,
            }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs mb-1" style={{ backgroundColor: card.color }}>
              ⭐
            </div>
            <span className="text-xs text-center line-clamp-2">{card.label}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
