export interface Run {
  boss: string;
  heals: number;
  revives: number;
  charmless: boolean;
  bell: boolean;
  prosthetic: boolean;
  art: boolean;
  cleared: boolean;
}
export interface Tier { stars:number; ranked:boolean; heal:number; revive:number }
export function difficulty(key:string): Tier;
export interface Result extends Tier {
  legacy: boolean;
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  boss: string;
}
export const BOSSES: Record<string, string>;
export const BOSS_ALIASES: Record<string, string>;
export function evaluate(run: Run, legacy?: boolean): Result;