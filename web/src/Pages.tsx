import { track } from './metrics';
import { Account } from './Account';
import { History } from './History';
import { exportTiers } from './exportTiers';
import { useEffect, useState } from 'react';
import { BOSSES, evaluate, difficulty } from '../scoring.mjs';
import { Illustration, areas } from './FieldGuide';
import { Stars } from './Stars';
import { nextChoice, useProfile, fights, check, place, clearBoard, resetProgress, tasks } from './profile';
import { recordLink } from './run';

function Stats(){
  const {clears,best}=useProfile();
  const scores=Object.values(best).map(r=>evaluate(r).score);
  return <div className="stats">
    {['Bosses','Mini-bosses'].map(group=>{
      const list=fights.filter(f=>f.group===group);
      const n=list.filter(f=>clears[f.boss]).length;
      return <a key={group} href="#progress">{group} cleared<b>{n} <small>/ {list.length}</small></b><progress value={n} max={list.length}/></a>
    })}
    <a href="#progress">Personal best<b>{scores.length?Math.max(...scores):'—'} <small>/ 100</small></b><small>{scores.length} opponents graded</small></a>
  </div>
}

export function Home(){
  const {clears}=useProfile();
  const [query,setQuery]=useState('');
  return <section className="page">
    <div className="banner">
      <Illustration entry={fights[0]}/>
      <div><small>SEKIRO  /  SHADOWS DIE TWICE</small>
        <h1>Measure your<br/><em>mastery.</em></h1>
        <a className="cta" href="#challenge">Check my score　↗</a>
      </div>
    </div>
    <div className="rowTitle"><h2>My progress</h2><a href="#progress">View checklist →</a></div>
    <Stats/>
    <div className="rowTitle"><h2>Field guide</h2><a href="#guide">All 121 entries →</a></div>
    <form className="quick" onSubmit={e=>{e.preventDefault();location.hash='guide?q='+encodeURIComponent(query)}}>
      <input aria-label="Search field guide" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search enemies, regions or tactics…"/><button>Search ↗</button>
    </form>
    <div className="featured">{[1,3,2].map(i=>{
      const e=fights[i];
      return <a key={i} href={'#guide?fight='+e.boss}><Illustration entry={e}/><div><small>{areas[e.area]} {clears[e.boss]?' · ✓':''}</small><h3>{e.name}</h3><Stars count={difficulty(e.boss).stars}/></div></a>
    })}</div>
  </section>
}

export function Progress(){
  const {clears,best}=useProfile();
  const [filter,setFilter]=useState('All');
  const [q,setQ]=useState('');
  const list=fights.filter(f=>(filter==='All'||filter===f.group||(filter==='Remaining'&&!clears[f.boss])||(filter==='Cleared'&&clears[f.boss]))&&BOSSES[f.boss].toLowerCase().includes(q.toLowerCase()));
  return <section className="page"><small>PERSONAL RECORDS</small><h1>My progress</h1>
    <Account/><Stats/><History/><h2>Checklist</h2><p>Check off a victory or save a score from Skill Check. Best scores combine challenge settings.</p>
    <div className="filters"><input type="search" aria-label="Find opponent" placeholder="Find opponent" value={q} onChange={ev=>setQ(ev.target.value)}/>
    <select aria-label="Show records" value={filter} onChange={ev=>setFilter(ev.target.value)}>{['All','Bosses','Mini-bosses','Remaining','Cleared'].map(f=><option key={f}>{f}</option>)}</select></div>
    {!list.length && <p>No matching fights.</p>}
    {list.map(({boss})=>{
      const run=best[boss];
      return <div className="track" key={boss}><label><input type="checkbox" checked={!!clears[boss]} onChange={()=>check(boss)}/>{BOSSES[boss]}</label>
        {run && <a href={recordLink(run)}>Best {evaluate(run).score} · {evaluate(run).grade}</a>}
        <a href={'#challenge?boss='+boss}>Grade ↗</a></div>
    })}
    <button className="plain" onClick={()=>{if(confirm('Clear your checklist, history and all personal bests?'))resetProgress()}}>Reset progress</button>
  </section>
}

export function RandomFight(){
  const pool=fights.filter(f=>difficulty(f.boss).ranked);
  const [index,setIndex]=useState(()=>Math.floor(Math.random()*pool.length));
  const [goal,setGoal]=useState(()=>Math.floor(Math.random()*tasks.length));
  const e=pool[index];
  useEffect(()=>{track('challenge_generated',e.boss)},[e.boss]);
  return <section className="page"><small>REFLECTION OF STRENGTH</small><h1>Random challenge</h1>
    <div className="draw"><Illustration entry={e}/><div>
      <Stars count={difficulty(e.boss).stars}/><h2>{e.name}</h2>
      <h3>{tasks[goal].title}</h3><p>{tasks[goal].hint}</p>
      <a className="cta" href={'#challenge?boss='+e.boss+'&task='+goal}>Take challenge →</a>
      <button className="plain" onClick={()=>{setIndex(nextChoice(index,pool.length));setGoal(nextChoice(goal,tasks.length))}}>Roll again ↻</button>
      <p><a href={'#guide?fight='+e.boss}>Read combat notes ↗</a></p>
    </div></div>
  </section>
}

export function TierMaker(){
  const {tiers}=useProfile();
  const [message,notify]=useState('');
  const [chosen,choose]=useState('');
  const [group,setGroup]=useState('Bosses');
  const [q,setQ]=useState('');
  const pool=fights.filter(f=>f.group===group);
  function assign(id:string,t:string){if(pool.some(f=>f.boss===id)){place(id,t);if(t)track('tier_assigned',id);choose('')}}
  return <section className="page"><small>PERSONAL RANKINGS</small><h1>Tier maker</h1>
    <p>Rank fights from hardest (S) to easiest (D). Drag a portrait or select one and tap a row. Your personal tier list has no effect on scores.</p>
    <div className="types">{['Bosses','Mini-bosses'].map(g=><button key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);choose('');setQ('')}}>{g}</button>)}</div>
    <p role="status">{chosen?'Placing '+BOSSES[chosen]+' · choose a row':pool.filter(e=>tiers[e.boss]).length+' / '+pool.length+' placed'}</p>
    {['S','A','B','C','D',''].map(t=><div key={t}>
      {!t && <div className="filters"><input type="search" placeholder="Search unplaced fights" aria-label="Search unplaced fights" value={q} onChange={e=>setQ(e.target.value)}/></div>}
      <div className="tierRow" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();assign(e.dataTransfer.getData('text/plain'),t)}}>
        <button className="tierName" onClick={()=>assign(chosen,t)}>{t||'Pool'}</button>
        <div className="slots" onClick={()=>assign(chosen,t)}>
          {pool.filter(f=>(tiers[f.boss]||'')===t&&(t||BOSSES[f.boss].toLowerCase().includes(q.toLowerCase()))).map(f=>
          <button key={f.boss} draggable title={BOSSES[f.boss]} aria-pressed={chosen===f.boss} onDragStart={ev=>ev.dataTransfer.setData('text/plain',f.boss)} onClick={ev=>{ev.stopPropagation();choose(chosen===f.boss?'':f.boss)}}><Illustration entry={f}/>{BOSSES[f.boss]}</button>)}
        </div>
      </div></div>)}
    <button className="cta" disabled={!pool.some(f=>tiers[f.boss])} onClick={async()=>{
      notify('');
      try {await exportTiers(group,tiers)} catch {notify('Could not create image. Please retry.')}
    }}>Download tier list ↓</button>
    <span role="status">{message}</span>
    <button className="plain" onClick={()=>{if(confirm('Reset both tier lists?')){clearBoard();choose('')}}}>Reset both lists</button>
  </section>
}
