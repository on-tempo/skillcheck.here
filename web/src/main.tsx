import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import mark from '../moon-katana-mark.svg';
import {FieldGuide} from './FieldGuide';
import {ScoreApp} from './ScoreApp';
import {Home,Progress,RandomFight,TierMaker} from './Pages';
import {AccountLink} from './Account';
import {account,startAccount,useAccount,memoryOnly,useProfile} from './profile';
import './shell.css';
import {Analytics} from './Analytics';
import {PrivacyChoice} from './PrivacyChoice';
import {track} from './metrics';

const routes=[
 ['home','Overview','M3 10L12 3L21 10V21H15V14H9V21H3Z'],
 ['guide','Field guide','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21'],
 ['challenge','Skill check','M4 3L8 4L20 18L18 20L4 8ZM15 19L20 14M3 21L9 15M5 14L10 19M15 8L20 3V8L17 11'],
 ['progress','My progress','M3 20V4M3 20H22M7 16V12M13 16V8M19 16V4'],
 ['tiers','Tier maker','M3 4H21V8H3ZM3 11H17V15H3ZM3 18H12V22H3Z'],
 ['random','Random challenge','M3 6H6Q9 6 12 12T18 18H21M17 14L21 18L17 22M3 18H6L9 15M15 9L18 6H21M17 2L21 6L17 10'],
 ['rules','Scoring rules','M12 2A10 10 0 1 1 11.99 2M12 11V17M12 7V8']
];
const rules=document.querySelector('template')!.innerHTML;
function App(){
  const [hash,setHash]=useState(location.hash);
  // Keep the active calculator mounted while reading guides or scoring rules.
  const [calculator,setCalculator]=useState(location.hash.startsWith('#challenge') ? location.hash : '#challenge');
  const [fold,toggle]=useState(false);
  const [open,setOpen]=useState(false);
  useProfile();
  const session=useAccount();
  useEffect(()=>{
    function navigate(){
      const next=location.hash;
      if(next.startsWith('#challenge?')) setCalculator(next);
      setHash(next);
      setOpen(false);
      window.scrollTo({top:0,behavior:'instant'});
    }
    window.addEventListener('hashchange',navigate);
    return ()=>window.removeEventListener('hashchange',navigate);
  },[]);
  const shared=hash.startsWith('#v=');
  const path=shared?'challenge':hash.slice(1).split('?')[0];
  const canView=location.protocol==='file:' || session.admin;
  const links=canView?[...routes,['analytics','Analytics','M3 3V21H21M7 17V12M12 17V5M17 17V9']]:routes;
  const current=links.find(r=>r[0]===path)||routes[0];
  const page=shared?'shared':current[0];
  useEffect(()=>{
    if(page!=='analytics' && !session.admin)track('page_view',page);
    if(hash==='#progress?signin=ok' && session.name){
      track('login_completed');
      window.history.replaceState(null,'','#progress');
    }
  },[hash,page,session.admin,session.name]);
  const Page=({guide:FieldGuide,progress:Progress,tiers:TierMaker,random:RandomFight} as Record<string,typeof Home>)[current[0]]||Home;
  return <div className={'shell '+(fold?'fold ':'')+(open?'open':'')}>
    <aside>
      <a className="brand" href="#home" onClick={()=>setOpen(false)}><img src={mark} width="34" alt="Skillcheck"/><b>skillcheck<span>.here</span></b></a>
      {links.map(([id,label,d],i)=><div key={id}>
        {[0,4,6,7].includes(i)&&<small>{i===7?'OWNER':i===0?'SEKIRO':i===4?'PLAY':'ABOUT'}</small>}
        <a title={label} aria-label={label} aria-current={current[0]===id?'page':undefined} href={'#'+id} onClick={()=>setOpen(false)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={d}/></svg><span>{label}</span>
        </a>
      </div>)}
    </aside>
    {open&&<button className="scrim" aria-label="Close menu" onClick={()=>setOpen(false)}/>}
    <div className="content">
      <div className="topbar"><button aria-label="Toggle navigation" onClick={()=>matchMedia('(max-width: 850px)').matches?setOpen(!open):toggle(!fold)}>☰</button>
      <span>Sekiro　 /　 <b>{current[1]}</b></span><AccountLink/></div>
      {session.error && path!=='progress'&&<p className="syncWarning" role="alert">{session.error} <a href="#progress">My progress →</a></p>}
      {memoryOnly()&&<p role="alert">Storage unavailable. Changes last only for this session.</p>}
      <main>
        {!shared && <div hidden={path!=='challenge'}>
          <ScoreApp key={calculator} route={calculator}/>
        </div>}
        {shared ? <ScoreApp key={hash} route={hash}/> :
          path==='analytics' ? (canView?<Analytics/>:<section className="page"><h1>Private analytics</h1><p>Sign in with an authorized Discord account to view this page.</p></section>) :
          path==='rules' ? <div dangerouslySetInnerHTML={{__html:rules}}/> :
          path!=='challenge' ? <Page key={hash}/> : null}
      </main>
      <footer>Unofficial Sekiro fan project · AI illustrations · Not affiliated with FromSoftware or Activision.<a href="privacy.html">Privacy</a>{!session.admin && <PrivacyChoice page={page}/>}</footer>
    </div>
  </div>
}
createRoot(document.getElementById('app')!).render(<Bootstrap/>);
function Bootstrap(){
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    void startAccount().then(()=>setReady(true));
    const warn=(event:BeforeUnloadEvent)=>{
      if(account().status!=='idle'){event.preventDefault();event.returnValue=true}
    };
    const logout=(event:StorageEvent)=>{
      if(event.key==='skillcheck.logout' && account().name)location.reload();
    };
    window.addEventListener('beforeunload',warn);
    window.addEventListener('storage',logout);
    return ()=>{
      window.removeEventListener('beforeunload',warn);
      window.removeEventListener('storage',logout);
    };
  },[]);
  return ready?<App/>:<p role="status">Loading Skillcheck…</p>
}
