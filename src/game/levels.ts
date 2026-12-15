import { LevelConfig, SessionConfig } from '../types/game';

function buildSessionsForLevel(
  level: 1 | 2 | 3 | 4 | 5,
  durations: {
    static: number;
    spider: number;
    reaction: number;
    movement: number;
    headshot: number;
    tracking: number;
    person: number;
  },
  reactionTime: number,
  reactionCount: number,
): SessionConfig[] {
  const sessions: SessionConfig[] = [
    {
      id: `l${level}-static`,
      index: 0,
      mode: 'static',
      category: 'precision',
      name: 'Estático',
      description: '4 esferas naranja simultáneas en posiciones aleatorias.',
      durationSeconds: durations.static,
    },
    {
      id: `l${level}-spider`,
      index: 1,
      mode: 'spider',
      category: 'precision',
      name: 'Tela de Araña',
      description: 'Alterna centro y periferia. Si fallas un tiro, vuelve al inicio.',
      durationSeconds: durations.spider,
    },
    {
      id: `l${level}-headshot`,
      index: 4,
      mode: 'headshot',
      category: 'precision',
      name: 'Headshots',
      description: 'Cilindro redondeado + cabeza: cuerpo 1x, headshot 3x puntos.',
      durationSeconds: durations.headshot,
    },
    {
      id: `l${level}-reaction`,
      index: 2,
      mode: 'reaction',
      category: 'speed',
      name: 'Reacción',
      description: `${reactionCount} objetivos temporales, ${reactionTime.toFixed(2)}s en pantalla.`,
      durationSeconds: durations.reaction,
    },
    {
      id: `l${level}-movement`,
      index: 3,
      mode: 'movement',
      category: 'speed',
      name: 'Movimiento',
      description: 'Trayectoria horizontal, vertical o aleatoria con cambios de dirección.',
      durationSeconds: durations.movement,
    },
    {
      id: `l${level}-tracking`,
      index: 5,
      mode: 'tracking',
      category: 'tracking',
      name: 'Tracking Esfera',
      description: 'Mantén el puntero sobre la esfera en movimiento para sumar puntos.',
      durationSeconds: durations.tracking,
    },
    {
      id: `l${level}-person-tracking`,
      index: 6,
      mode: 'person_tracking',
      category: 'tracking',
      name: 'Tracking Personas',
      description: 'Personas caminando con paradas y giros: solo suma sobre la cabeza.',
      durationSeconds: durations.person,
    },
  ];
  return sessions.sort((a, b) => a.index - b.index);
}

export const LEVELS: LevelConfig[] = [
  {
    level: 1,
    title: 'Nivel 1 — Iniciación',
    subtitle: 'Objetivos amplios · Reacción 2.00s · Ritmo base',
    sphereRadius: 0.36,
    speedMultiplier: 1.0,
    reactionLifetimeSeconds: 2.0,
    reactionConcurrent: 2,
    unlockPrevLevelScore: 0,
    sessions: buildSessionsForLevel(
      1,
      {
        static: 120,
        spider: 90,
        reaction: 60,
        movement: 60,
        headshot: 90,
        tracking: 60,
        person: 60,
      },
      2.0,
      2,
    ),
  },
  {
    level: 2,
    title: 'Nivel 2 — Control',
    subtitle: 'Objetivos medianos · Reacción 1.65s · +25% velocidad',
    sphereRadius: 0.31,
    speedMultiplier: 1.25,
    reactionLifetimeSeconds: 1.65,
    reactionConcurrent: 2,
    unlockPrevLevelScore: 1000,
    sessions: buildSessionsForLevel(
      2,
      {
        static: 105,
        spider: 80,
        reaction: 60,
        movement: 60,
        headshot: 80,
        tracking: 60,
        person: 60,
      },
      1.65,
      2,
    ),
  },
  {
    level: 3,
    title: 'Nivel 3 — Precisión',
    subtitle: 'Objetivos compactos · Reacción 1.35s · +50% velocidad',
    sphereRadius: 0.26,
    speedMultiplier: 1.5,
    reactionLifetimeSeconds: 1.35,
    reactionConcurrent: 3,
    unlockPrevLevelScore: 1400,
    sessions: buildSessionsForLevel(
      3,
      {
        static: 90,
        spider: 75,
        reaction: 60,
        movement: 60,
        headshot: 75,
        tracking: 60,
        person: 60,
      },
      1.35,
      3,
    ),
  },
  {
    level: 4,
    title: 'Nivel 4 — Reflejos',
    subtitle: 'Objetivos pequeños · Reacción 1.00s · +85% velocidad',
    sphereRadius: 0.21,
    speedMultiplier: 1.85,
    reactionLifetimeSeconds: 1.0,
    reactionConcurrent: 4,
    unlockPrevLevelScore: 1800,
    sessions: buildSessionsForLevel(
      4,
      {
        static: 75,
        spider: 65,
        reaction: 45,
        movement: 60,
        headshot: 65,
        tracking: 45,
        person: 60,
      },
      1.0,
      4,
    ),
  },
  {
    level: 5,
    title: 'Nivel 5 — Élite',
    subtitle: 'Micro-objetivos · Reacción 0.70s · Velocidad máxima',
    sphereRadius: 0.17,
    speedMultiplier: 2.25,
    reactionLifetimeSeconds: 0.7,
    reactionConcurrent: 5,
    unlockPrevLevelScore: 2200,
    sessions: buildSessionsForLevel(
      5,
      {
        static: 60,
        spider: 55,
        reaction: 45,
        movement: 45,
        headshot: 60,
        tracking: 45,
        person: 45,
      },
      0.7,
      5,
    ),
  },
];
