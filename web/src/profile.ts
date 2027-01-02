import { useSyncExternalStore } from 'react';
import { BOSSES, evaluate, type Run } from '../scoring.mjs';
import entries from './field.json' with { type: 'json' };

export const fights = entries.filter(e=>e.boss);
export const tasks = [
  { title:'No healing', hint:'Finish without using any healing items.', test:(r:Run)=>r.heals===0 },
  { title:'One life', hint:'Clear the fight without resurrecting.', test:(r:Run)=>r.revives===0 },
  { title:'Steel alone', hint:'No prosthetic tools or combat arts.', test:(r:Run)=>!r.prosthetic && !r.art },
  { title:'Two heals or fewer', hint:'Use at most two heals and no resurrection.', test:(r:Run)=>r.heals<=2 && !r.revives },
];

export type Entry = { run:Run; at:number|null; version:2 };
type Profile = {
  clears:Record<string,boolean>;
  best:Record<string,Run>;
  tiers:Record<string,string>;
  history:Entry[];
};
const key='skillcheck.profile.v3';
const empty:Profile={clears:{},best:{},tiers:{},history:[]};
const known=(id:string)=>Object.hasOwn(BOSSES,id);
const grades=['S','A','B','C','D',''];

function requireValid(ok:unknown):asserts ok {
  if(!ok) throw Error('Invalid Skillcheck backup.');
}

function validatedRun(run:Run):Run {
  requireValid(run && typeof run.boss==='string' && known(run.boss));
  evaluate(run);
  const {boss,heals,revives,bell,charmless,art,prosthetic,cleared}=run;
  return {boss,heals,revives,bell,charmless,art,prosthetic,cleared};
}

function parseProfile(value:Profile):Profile {
  for(const map of [value.clears,value.best,value.tiers]){
    requireValid(map && typeof map==='object' && !Array.isArray(map));
    requireValid(Object.keys(map).every(known));
  }
  requireValid(Object.values(value.clears).every(v=>typeof v==='boolean'));
  requireValid(Object.values(value.tiers).every(v=>grades.includes(v)));
  const best:Record<string,Run>={};
  for(const [id,run] of Object.entries(value.best)){
    requireValid(validatedRun(run).boss===id);
    best[id]=validatedRun(run);
  }
  // V3 kept only each best run. Its date was never recorded.
  const history:Entry[]=value.history===undefined
    ? Object.values(best).map(run=>({run,at:null,version:2}))
    : value.history;
  requireValid(Array.isArray(history));
  return {clears:value.clears,tiers:value.tiers,best,history:history.map(({run,at,version})=>{
    requireValid(version===2 && (at===null || (Number.isSafeInteger(at) && at>0 && at<=8640000000000000)));
    const valid=validatedRun(run);
    requireValid(best[valid.boss] && evaluate(best[valid.boss]).score>=evaluate(valid).score);
    return {run:valid,at,version};
  })};
}

let state=empty;
let temporary=false;
try {
  const raw=localStorage.getItem(key);
  if(raw) state=parseProfile(JSON.parse(raw));
} catch {temporary=true}
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
const snapshot=()=>state;
export function useProfile(){return useSyncExternalStore(subscribe,snapshot,snapshot)}
export function memoryOnly(){return temporary}
function change(patch:Partial<Profile>,required=false){
  const next={...state,...patch};
  if(info.name){
    state=next;
    listeners.forEach(f=>f());
    void sync();
    return;
  }
  try {
    localStorage.setItem(key,JSON.stringify(next));
    temporary=false;
  } catch {
    if(required) throw Error('Could not save backup. Check browser storage.');
    temporary=true;
  }
  state=next;
  listeners.forEach(f=>f());
}
export function check(id:string){
  if(known(id)) change({clears:{...state.clears,[id]:!state.clears[id]}});
}
export function save(input:Run){
  const run=validatedRun(input);
  const previous=state.best[run.boss];
  const improved=!previous || evaluate(run).score>evaluate(previous).score;
  change({
    clears:{...state.clears,[run.boss]:true},
    best:improved?{...state.best,[run.boss]:run}:state.best,
    history:[{run,at:Date.now(),version:2},...state.history],
  });
  return {run,message:improved?'Personal best saved':'Clear saved · previous best kept'};
}
export function place(id:string,grade:string){
  if(known(id)&&grades.includes(grade))change({tiers:{...state.tiers,[id]:grade}});
}
export function clearBoard(){change({tiers:{}})}
export function resetProgress(){change({clears:{},best:{},history:[]})}

export function exportProfile(){
  return JSON.stringify({format:'skillcheck-3.1',profile:state},null,2);
}
export function prepareImport(json:string){
  const data=JSON.parse(json);
  requireValid(data.format==='skillcheck-3.1' && Array.isArray(data.profile?.history));
  const profile=parseProfile(data.profile);
  return {
    count:profile.history.length,
    restore:()=>change(profile,true),
  };
}
export function sameChallenge(a:Run,b:Run){
  return a.boss===b.boss && a.bell===b.bell && a.charmless===b.charmless;
}

export function nextChoice(index:number,size:number,random=Math.random){
  if(size<2) return 0;
  return (index+1+Math.floor(random()*(size-1)))%size;
}

type AccountState = {
  admin?:boolean; name?:string; enabled:boolean; revision:number;
  status:'idle'|'saving'|'error'; error?:string;
};
let info:AccountState={enabled:false,revision:0,status:'idle'};
let csrf='';
let guest=state;
const accountListeners=new Set<()=>void>();
function subscribeAccount(fn:()=>void){
  accountListeners.add(fn);
  return ()=>{accountListeners.delete(fn)};
}
export const account=()=>info;
export function useAccount(){return useSyncExternalStore(subscribeAccount,account,account)}
function report(patch:Partial<AccountState>){
  info={...info,...patch};
  accountListeners.forEach(fn=>fn());
}
export function hasGuest(){
  return guest.history.length>0 || Object.values(guest.clears).some(Boolean) || Object.values(guest.tiers).some(Boolean);
}
export function copyGuest(){
  if(info.name && !info.revision && info.status==='idle')change(guest);
}

export async function startAccount(){
  if(location.protocol==='file:')return;
  try {
    const response=await fetch('/api/account',{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error();
    const data=await response.json();
    if(data.name){
      const loaded=data.profile?parseProfile(data.profile):empty;
      guest=state;
      state=loaded;
      temporary=false;
      csrf=data.csrf;
      report({enabled:true,name:data.name,admin:data.admin===true,revision:data.revision});
    }else report({enabled:data.enabled});
  }catch{
    report({error:'Account unavailable. Changes will stay in guest mode on this device.'});
  }
}

async function sync(){
  if(!info.name || info.status==='saving')return;
  report({status:'saving',error:undefined});
  try {
    // Serialize writes so rapid checklist edits cannot race each other.
    for(;;){
      const pending=state;
      const response=await fetch('/api/account/progress',{
        method:'POST',headers:{'Content-Type':'application/json','X-Skillcheck':csrf},
        body:JSON.stringify({profile:pending,revision:info.revision}),signal:AbortSignal.timeout(15000)
      });
      if(!response.ok){
        const reason=response.status===409?'Another device updated your progress.':
          [401,403].includes(response.status)?'Your session changed.':'Save failed.';
        report({status:'error',error:reason+' Export JSON before reloading to keep your changes.'});
        return;
      }
      const {revision}=await response.json();
      report({revision});
      if(state===pending)break;
    }
    report({status:'idle'});
  }catch{
    report({status:'error',error:'Unsaved changes. Retry or export JSON before leaving.'});
  }
}
export function retrySync(){void sync()}
export async function signOut(){
  if(info.status==='saving')return;
  if(info.status==='error' && !confirm('Leave without saving? Export a backup first to keep unsaved changes.'))return;
  try{
    const response=await fetch('/api/account/logout',{method:'POST',headers:{'X-Skillcheck':csrf}});
    if(!response.ok && response.status!==401)throw Error();
    report({status:'idle'});
    try{sessionStorage.removeItem('skillcheck.draft.3.1')}catch{}
    localStorageEvent();
    location.reload();
  }catch{report({error:'Log out failed. Check your connection and try again.'})}
}
function localStorageEvent(){
  try{localStorage.setItem('skillcheck.logout',String(Date.now()))}catch{}
}
