import {useEffect,useState} from 'react';
import {BOSSES} from '../scoring.mjs';
import {Illustration} from './FieldGuide';
import {fights} from './profile';
import {csv,events,pages,type Summary} from './metrics';
import './analytics.css';

const num=(n:number)=>n.toLocaleString('en-US');
const pct=(n:number,d:number)=>d?(100*n/d).toFixed(1)+'%':'—';
const date=(s:string)=>new Date(s+'T00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const series={visitors:'Browsers',views:'Page views',scores:'Scores'};
type Metric=keyof typeof series;

function Trend({data}:{data:Summary}){
  const [metric,choose]=useState<Metric>('visitors');
  const [focus,point]=useState(-1);
  const days=data.daily;
  const selected=focus>=0 && focus<days.length?focus:days.length-1;
  const high=Math.max(4,Math.ceil(Math.max(...days.map(d=>d[metric]))/4)*4);
  const x=(i:number)=>days.length===1?300:600*i/(days.length-1);
  const y=(i:number)=>168-164*days[i][metric]/high;
  const path=days.map((_,i)=>(i?'L':'M')+x(i)+' '+y(i)).join(' ');
  return <section className="metricBox">
    <div className="meterHead"><h2>Daily activity</h2>
      <select aria-label="Daily activity metric" value={metric} onChange={e=>choose(e.target.value as Metric)}>
        {Object.entries(series).map(([k,label])=><option value={k} key={k}>{label}</option>)}
      </select>
    </div>
    <p aria-live="polite">{date(days[selected].date)} · <b>{num(days[selected][metric])}</b> {series[metric].toLowerCase()}</p>
    <div className="graph">
      <div>{[4,3,2,1,0].map(i=><span key={i}>{num(high*i/4)}</span>)}</div>
      <div className="plot">
        <svg viewBox="0 0 600 172" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8ddac8" stopOpacity=".35"/><stop offset="1" stopColor="#8ddac8" stopOpacity="0"/></linearGradient></defs>
          {[4,45,86,127,168].map(n=><path key={n} d={'M0 '+n+'H600'} stroke="#345057" strokeDasharray="4 5"/>)}
          {days.length>1 && <><path d={path+' L600 168 H0 Z'} fill="url(#mist)"/>
          <path d={path} stroke="#98e0ce" strokeWidth="2.5" vectorEffect="non-scaling-stroke" fill="none"/></>}
          <path d={'M'+x(selected)+' 0V168'} stroke="#bdcec9" strokeDasharray="3 4"/>
        </svg>
        <i style={{top:y(selected)/172*100+'%',left:x(selected)/6+'%'}}/>
        <input type="range" min={0} max={days.length-1} value={selected} aria-label="Day to inspect"
          aria-valuetext={days[selected].date+' '+days[selected][metric]}
          onChange={e=>point(Number(e.target.value))}
          onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect();point(Math.round((e.clientX-rect.left)/rect.width*(days.length-1)))}}/>
        <div className="dates">{days.map((d,i)=>i===0 || i===days.length-1 || (i%Math.ceil(days.length/5)===0 && i<days.length-2)?<span key={i} style={{left:x(i)/6+'%'}}>{date(d.date)}</span>:null)}</div>
      </div>
    </div>
  </section>
}

function Results({data}:{data:Summary}){
  const [more,toggle]=useState(false);
  const count=(key:keyof typeof events)=>data.events[key]?.count||0;
  const cards=[
    ['Active browsers',num(data.visitors),'Distinct browser IDs'],
    ['Page views',num(count('page_view')),'Including repeat views'],
    ['Scores calculated',num(count('score_calculated')),'Ranked and practice'],
    ['Repeat browsers',data.days===1?'—':pct(data.returning,data.visitors),data.days===1?'Choose 7 or 30 days':num(data.returning)+' active on 2+ days']
  ];
  return <>
    {!data.visitors && <p role="status">No opted-in activity in this period. Admin sessions are excluded.</p>}
    <div className="meterCards">{cards.map(([label,value,hint])=><div className="metricBox" key={label}>
      <span>{label}</span><strong>{value}</strong><small>{hint}</small>
    </div>)}</div>
    <div className="meterGrid">
      <Trend data={data}/>
      <section className="metricBox">
        <div className="meterHead"><h2>Top opponents</h2><small>By scores</small></div>
        {!data.opponents.length && <p>No scores yet.</p>}
        {data.opponents.slice(0,more?undefined:5).map(({id,count:n})=>{
          const fight=fights.find(f=>f.boss===id);
          return <a className="meterFight" key={id} href={'#guide?fight='+id}>
            {fight&&<Illustration entry={fight}/>}
            <div>{BOSSES[id]||id}<div className="meterBar"><i style={{width:pct(n,data.opponents[0].count)}}/></div></div>
            <b>{num(n)}</b>
          </a>
        })}
        {data.opponents.length>5&&<button className="expandMeter" onClick={()=>toggle(!more)}>{more?'Show less ↑':'All opponents ↓'}</button>}
      </section>
      <section className="metricBox">
        <h2>From visit to save</h2>
        <p>Unique browsers with each action during the period. Actions can happen in any order.</p>
        {([['Any activity',data.visitors],['Calculated a score',data.graders],['Calculated and saved',data.savers]] as const).map(([label,n])=>
          <div className="meterStep" key={label}><span>{label}</span><b>{num(n)}</b><small>{pct(n,data.visitors)}</small>
            <div className="meterBar"><i style={{width:pct(n,data.visitors)}}/></div></div>)}
        <h2>Page views</h2>
        {data.pages.map(p=><div className="meterStep" key={p.id}><span>{pages[p.id]}</span><b>{num(p.count)}</b><small>{pct(p.count,count('page_view'))}</small></div>)}
      </section>
      <section className="metricBox">
        <h2>Actions</h2>
        <table><thead><tr><th>Event</th><th>Total</th><th>Browsers</th></tr></thead>
          <tbody>{Object.entries(events).map(([key,title])=>{
            const item=data.events[key as keyof typeof events];
            return <tr key={key}><td>{title}</td><td>{num(item?.count||0)}</td><td>{num(item?.visitors||0)}</td></tr>
          })}</tbody>
        </table>
      </section>
    </div>
    <p>Only consenting browsers are counted. Clearing cookies or changing devices creates a new ID. Save actions count clicks after local validation, not confirmed cloud writes. Counts are estimates.</p>
  </>
}

function download(data:Summary,demo:boolean){
  const href=URL.createObjectURL(new Blob([csv(data)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=href;
  a.download='skillcheck-'+(demo?'sample-':'')+data.days+'d-'+data.daily.at(-1)!.date+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
export function Analytics(){
  const demo=location.protocol==='file:';
  const samples=(globalThis as typeof globalThis & {offlineReports?:Record<number,Summary>}).offlineReports;
  const [days,period]=useState(7);
  const [version,refresh]=useState(0);
  const [report,show]=useState<Summary>();
  const [error,fail]=useState('');
  const data=demo?samples?.[days]:report;
  useEffect(()=>{
    if(demo)return;
    const controller=new AbortController();
    fail('');show(undefined);
    const timeout=setTimeout(()=>controller.abort(),15000);
    let active=true;
    fetch('/api/analytics/summary?days='+days,{cache:'no-store',signal:controller.signal})
      .then(async r=>{
        if(!r.ok)throw Error();
        const next=await r.json();
        if(active)show(next);
      }).catch(()=>{if(active)fail('Could not load analytics. Check your admin session and retry.')})
      .finally(()=>clearTimeout(timeout));
    return ()=>{active=false;controller.abort();clearTimeout(timeout)};
  },[version,days,demo]);
  return <section className="page metrics">
    <small>{demo?'OFFLINE PREVIEW · SAMPLE DATA':'OWNER ONLY · OPTED-IN ACTIVITY'}</small>
    <div className="meterHead">
      <h1>Analytics</h1>
      <div className="meterControls">{[1,7,30].map(n=><button key={n} aria-pressed={n===days} onClick={()=>period(n)}>{n===1?'Today':n+' days'}</button>)}
        {!demo&&<button onClick={()=>refresh(v=>v+1)}>Refresh</button>}
        {data&&data.days===days&&<button onClick={()=>download(data,demo)}>CSV ↓</button>}
      </div>
    </div>
    {error?<p role="alert">{error}</p>:data && data.days===days?<>
      <p>{data.daily[0].date} — {data.daily.at(-1)!.date} · UTC · {demo?'Simulated activity only':'Includes today so far'}</p>
      <Results key={days} data={data}/>
    </>:<p role="status">Loading report…</p>}
  </section>
}
