import {useState} from 'react';
import {choice,setChoice,track} from './metrics';

export function PrivacyChoice({page}:{page:string}){
  const [open,show]=useState(!choice());
  const [notice,message]=useState('');
  if(location.protocol==='file:')return null;
  function decide(value:'yes'|'no'){
    const first=choice()!=='yes';
    setChoice(value);
    if(first && choice()==='yes' && page!=='analytics')track('page_view',page);
    message(choice()===value?'':'Analytics disabled by browser settings.');
    show(false);
  }
  return <>
    <button className="metricsChoice" onClick={()=>show(true)}>Analytics settings</button>
    {notice}
    {open&&<section className="consent" aria-label="Analytics preferences">
      <div><strong>Help improve Skillcheck?</strong>
      <p>Allow optional counts of visits and actions using a browser identifier for 30 days. No ads or session recordings. <a href="/privacy.html">Privacy</a></p></div>
      <div><button onClick={()=>decide('no')}>Decline</button><button onClick={()=>decide('yes')}>Allow analytics</button></div>
    </section>}
  </>
}
