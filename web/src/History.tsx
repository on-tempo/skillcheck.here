import { useState } from 'react';
import { BOSSES, evaluate } from '../scoring.mjs';
import { exportProfile, prepareImport, sameChallenge, useProfile } from './profile';
import { recordLink } from './run';

export function History(){
  const {history,best}=useProfile();
  const [message,setMessage]=useState('');
  const [boss,filter]=useState('');
  const [limit,show]=useState(6);
  const selected=history.filter(e=>!boss||e.run.boss===boss);
  const visible=selected.slice(0,limit);

  function download(){
    const url=URL.createObjectURL(new Blob([exportProfile()],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='skillcheck-progress.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function restore(file:File){
    try {
      const backup=prepareImport(await file.text());
      if(!confirm('Replace your current profile’s history, bests, checklist and tier lists with the backup ('+backup.count+' records)?'))return;
      backup.restore();
      filter('');
      show(6);
      setMessage('Backup restored.');
    } catch {
      setMessage('Import failed. Check the backup file and browser storage. Your records were kept.');
    }
  }
  return <section className="history">
    <div className="rowTitle"><h2>Run history</h2><small>{history.length} saved</small></div>
    <p>Changes compare your previous clear of the same opponent with the same Charm and Bell settings.</p>
    {history.length>0 ? <>
      <div className="filters">
        <select aria-label="History by opponent" value={boss} onChange={e=>{filter(e.target.value);show(6)}}>
          <option value="">All saved opponents</option>
          {Object.keys(best).map(id=><option key={id} value={id}>{BOSSES[id]}</option>)}
        </select>
      </div>
      {visible.map(({run,at,version},i)=>{
        const prior=selected.slice(i+1).find(item=>sameChallenge(run,item.run));
        const {score,grade}=evaluate(run);
        const delta=prior ? score-evaluate(prior.run).score : null;
        return <div className="historyRow" key={i}>
          <div><a href={recordLink(run)}>{BOSSES[run.boss]} ↗</a>
            <small>{at===null?'Imported V3 best':new Date(at).toLocaleString()} · v{version}</small>
            <small>{run.heals} heals · {run.revives} revives · {run.charmless?'Charmless':'Charm retained'} · {run.bell?'Bell on':'Bell off'}</small>
          </div>
          <div><strong>{score} · {grade}</strong>
            <small>{delta===null?'First saved clear':(delta>0?'+':'')+delta+' pts'}</small>
          </div>
        </div>
      })}
      {limit<selected.length && <button className="plain" onClick={()=>show(limit+12)}>Show earlier clears ↓</button>}
    </> : <p>No saved clears yet. <a href="#challenge">Grade your first fight →</a></p>}
    <details>
      <summary>Back up or restore my progress</summary>
      <p>Download a copy before clearing browser data. It includes your checklist, runs, personal bests and tier lists.</p>
      <button className="cta" onClick={download}>Export JSON ↓</button>
      <label className="importLabel">Restore from JSON
        <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0];
          e.target.value='';
          if(file)void restore(file);
        }}/>
      </label>
      <p role="status">{message}</p>
    </details>
  </section>;
}
