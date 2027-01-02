import { BOSSES, type Run } from '../scoring.mjs';

export type Draft = Omit<Run,'heals'|'revives'> & {heals:string; revives:string};
const key='skillcheck.draft.3.1';
let memory:Draft|undefined;

export function remember(draft:Draft){
  memory=draft;
  try {sessionStorage.setItem(key,JSON.stringify(draft))} catch { /* keep the in-tab copy */ }
}

export function restoreDraft(fallback:Draft,explicitBoss:string):Draft{
  try {
    const draft:Draft=memory ?? JSON.parse(sessionStorage.getItem(key) || 'null');
    if(!draft || typeof draft.boss!=='string'|| !Object.hasOwn(BOSSES,draft.boss))return fallback;
    if(explicitBoss && draft.boss!==explicitBoss)return fallback;
    if(typeof draft.heals!=='string'||typeof draft.revives!=='string')return fallback;
    const {boss,heals,revives,art,bell,charmless,cleared,prosthetic}=draft;
    if(![art,bell,charmless,cleared,prosthetic].every(v=>typeof v==='boolean'))return fallback;
    return {boss,heals,revives,art,bell,charmless,cleared,prosthetic};
  } catch {return fallback}
}
