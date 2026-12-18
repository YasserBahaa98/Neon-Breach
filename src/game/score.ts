// Scoring rules. Pure logic: combo tiers, multipliers, grades. Values live in config.ts.
import { SCORING } from '../config.ts';

export interface ComboTier { at: number; mult: number; label: string; color: string }

/** The combo tier reached at a combo count (the highest tier whose `at` <= combo). */
export function tierFor(combo: number): ComboTier {
  let t = SCORING.tiers[0];
  for (const x of SCORING.tiers) if (combo >= x.at) t = x;
  return t;
}

export const multiplierFor = (combo: number) => tierFor(combo).mult;

export interface RunStats {
  score: number;
  shots: number;
  hits: number;
  kills: number;
  headshots: number;
  maxCombo: number;
  damageTaken: number;
  maxHp: number;
  par: number;
}

export const accuracyOf = (s: Pick<RunStats, 'shots' | 'hits'>) => (s.shots > 0 ? s.hits / s.shots : 0);

/** A 0..1 rating: score against the level's par (capped at 1), accuracy, and health kept. Weights in SCORING.gradeWeights. */
export function ratingOf(s: RunStats): number {
  const w = SCORING.gradeWeights;
  const scorePart = Math.min(1, s.par > 0 ? s.score / s.par : 0);
  const accPart = accuracyOf(s);
  const hpPart = s.maxHp > 0 ? Math.max(0, 1 - s.damageTaken / s.maxHp) : 0;
  return w.score * scorePart + w.accuracy * accPart + w.health * hpPart;
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

export function gradeOf(s: RunStats, cleared = true): Grade {
  if (!cleared) return 'D';
  const r = ratingOf(s);
  for (const [g, min] of SCORING.grades) if (r >= min) return g;
  return 'D';
}

/** Points for one kill: base x headshot bonus x combo multiplier, rounded to 10. */
export function killPoints(base: number, headshot: boolean, combo: number): number {
  const raw = base * (headshot ? SCORING.headshotMult : 1) * multiplierFor(combo);
  return Math.round(raw / 10) * 10;
}
