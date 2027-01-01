import { track } from './metrics';
import { difficulty } from '../scoring.mjs';
import { Stars } from './Stars';
import { useEffect, useRef, useState } from 'react';
import entries from './field.json' with { type: 'json' };
import './field.css';

type Entry = typeof entries[number];
export const sheets = import.meta.glob('./field*.jpg', {eager:true, import:'default'}) as Record<string,string>;
export const areas:Record<string,string> = {
  Castle:'Ashina Castle', Outskirts:'Ashina Outskirts', Reservoir:'Ashina Reservoir',
  Dungeon:'Abandoned Dungeon', Palace:'Fountainhead Palace', Hirata:'Hirata Estate',
  Valley:'Sunken Valley', Depths:'Ashina Depths', Temple:'Senpou Temple', Gauntlet:'Gauntlets of Strength'
};
const groups = ['All','Bosses','Mini-bosses','Enemies','Special'];
const normalize = (s:string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g,'');

export function Illustration({entry:e}:{entry:Entry}) {
  const n = e.sheet ? 4 : 3;
  const x = e.tile % n, y = Math.floor(e.tile / n);
  return <span className="plate" aria-hidden="true"><span style={{
    backgroundImage:'url('+sheets['./field'+(e.sheet || '')+'.jpg']+')',
    backgroundSize:n*100+'% '+n*100+'%',
    backgroundPosition:x*100/(n-1)+'% '+y*100/(n-1)+'%'
  }}/></span>;
}

function Detail({entry:e,close}:{entry:Entry;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=ref.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog aria-labelledby="guide-title" ref={ref} onCancel={close} onClick={ev=>{if(ev.target===ref.current)close()}}>
    <article>
      <Illustration entry={e}/>
      <button className="dismiss" aria-label="Close guide" onClick={close}>×</button>
      <div className="notes">
        <small>{areas[e.area]} · {e.group}</small>
        <h2 id="guide-title">{e.name}</h2>
        {e.boss && <Stars count={difficulty(e.boss).stars}/>}
        <h3>Combat notes</h3>
        <p>{e.tip}</p>
        {e.boss && <a href={'#challenge?boss='+e.boss}>{difficulty(e.boss).ranked ? 'Grade this rematch' : 'Grade a practice clear'} →</a>}

      </div>
    </article>
  </dialog>;
}

export function FieldGuide(){
  const params=new URLSearchParams(location.hash.split('?')[1]);
  const [group,setGroup]=useState('All'), [area,setArea]=useState(''), [query,setQuery]=useState(params.get('q')||'');
  const [active,select]=useState<Entry|null>(entries.find(e=>e.boss && e.boss===params.get('fight'))||null);
  useEffect(()=>{if(active)track('guide_view',active.boss||'')},[active]);
  const [limit,setLimit]=useState(12);
  const matches=entries.filter(e=>(group==='All'||e.group===group)&&(!area||area===e.area)&&
    normalize([e.name,e.alias,areas[e.area],e.tip].join(' ')).includes(normalize(query)));
  return <section className="guide" id="guide">
    <div className="guideHead">
      <div><small>SEKIRO / FIELD GUIDE</small><h1>Know your enemy.</h1></div>
      <a href="#challenge">Check your score ↘</a>
    </div>
    <div className="filters">
      <input type="search" aria-label="Search the guide" placeholder="Search by name, region or tactic…" value={query} onChange={ev=>{setQuery(ev.target.value);setLimit(12)}}/>
      <select aria-label="Region" value={area} onChange={ev=>{setArea(ev.target.value);setLimit(12)}}>
        <option value="">All regions</option>
        {Object.entries(areas).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <div className="types">{groups.map(g=><button key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);setLimit(12)}}>{g} <span>{g==='All'?entries.length:entries.filter(e=>e.group===g).length}</span></button>)}</div>
    <div className="plates">{matches.slice(0,limit).map(e=>
      <button key={e.sheet+'-'+e.tile} onClick={()=>select(e)}>
        <Illustration entry={e}/>
        <span className="caption"><small>{e.group==='Bosses'?'Boss':e.group==='Mini-bosses'?'Mini-boss':e.group==='Enemies'?'Enemy':'Special'} · {areas[e.area]}</small><strong>{e.name}</strong>{e.boss && <Stars count={difficulty(e.boss).stars}/>}</span>
      </button>)}</div>
    <div className="guideEnd">
      <span role="status">{Math.min(matches.length,limit)} of {matches.length} entries · AI illustrations</span>
      {limit<matches.length && <button onClick={()=>setLimit(limit+24)}>Show more ↓</button>}
      {!matches.length && <button onClick={()=>{setQuery('');setGroup('All');setArea('')}}>Clear filters</button>}
      {limit<matches.length && <button onClick={()=>setLimit(entries.length)}>Show all</button>}
      {limit>12 && <a href="#guide">Back to filters ↑</a>}
    </div>
    {active && <Detail entry={active} close={()=>select(null)}/>}
  </section>;
}
