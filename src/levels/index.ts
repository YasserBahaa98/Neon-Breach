import { rooftop } from './rooftop.ts';
import { canyon } from './canyon.ts';
import { casino } from './casino.ts';
import { orbital } from './orbital.ts';
import type { LevelDef } from './types.ts';

/** The campaign, in order. */
export const LEVELS: LevelDef[] = [rooftop, canyon, casino, orbital];
