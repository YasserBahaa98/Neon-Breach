// Settings, high scores and unlocks, kept in localStorage.
import type { Grade } from './score.ts';
import type { Quality } from '../engine/render.ts';

export interface Settings {
  sensitivity: number; // 0.5..2
  smoothing: number; // 0..1 (more = steadier, more lag)
  aimAssist: boolean;
  tiltLean: boolean;
  master: number;
  sfx: number;
  music: number;
  quality: Quality | 'auto';
  shake: number; // 0..1
}

export interface ScoreEntry { name: string; score: number; grade: Grade; acc: number; date: number }

interface SaveData {
  v: 1;
  settings: Settings;
  scores: Record<string, ScoreEntry[]>;
  cleared: string[];
  name: string;
}

const KEY = 'neon-breach-v1';
const DEFAULTS: SaveData = {
  v: 1,
  settings: { sensitivity: 1, smoothing: 0.5, aimAssist: true, tiltLean: true, master: 0.9, sfx: 0.9, music: 0.6, quality: 'auto', shake: 1 },
  scores: {},
  cleared: [],
  name: 'ACE',
};

function load(): SaveData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw?.v === 1) return { ...DEFAULTS, ...raw, settings: { ...DEFAULTS.settings, ...raw.settings } };
  } catch {}
  return structuredClone(DEFAULTS);
}

export const save = {
  data: load(),
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} },
  get settings() { return this.data.settings; },
  scores(level: string) { return this.data.scores[level] ?? []; },
  best(level: string): ScoreEntry | undefined { return this.scores(level)[0]; },
  /** Is this score good enough for the top 5? */
  qualifies(level: string, score: number) { const s = this.scores(level); return score > 0 && (s.length < 5 || score > s[s.length - 1].score); },
  /** Adds a score; returns its rank (0-based) or -1. */
  addScore(level: string, e: ScoreEntry): number {
    const s = [...this.scores(level), e].sort((a, b) => b.score - a.score).slice(0, 5);
    this.data.scores[level] = s;
    this.write();
    return s.indexOf(e);
  },
  isCleared(level: string) { return this.data.cleared.includes(level); },
  clear(level: string) { if (!this.isCleared(level)) { this.data.cleared.push(level); this.write(); } },
};
