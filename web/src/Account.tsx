import { account, useAccount, copyGuest, hasGuest, signOut, retrySync } from './profile';

export function AccountLink(){
  const {name,enabled,status}=useAccount();
  if(!name && enabled)return <a className="discord" href="/api/account/login">Log in with Discord</a>;
  return <a className="accountLink" href="#progress">{name ? (status==='error'?'Sync failed':name) : 'Guest · My progress'}</a>;
}

export function Account(){
  const {enabled,name,status,error}=useAccount();
  const offline=location.protocol==='file:';
  return <section className="accountPanel">
    <div><small>{name?'DISCORD ACCOUNT':'GUEST MODE'}</small>
      <h2>{name || 'Keep your progress across devices'}</h2>
      <p role="status">{name ? (error || (status==='saving'?'Saving changes…':'Saved to your account · Reload to see updates from other devices.'))
        : offline?'Offline preview · Sign in on the connected site to sync.':
          error || (enabled?'Guest records stay in this browser. Log in to save new clears, your checklist and tiers across devices.':'Guest records stay in this browser. Discord login is not configured.')}</p>
      {!name && location.hash.includes('signin=failed')&&<p role="alert">Discord sign-in was cancelled or failed. Please try again.</p>}
    </div>
    <div className="accountActions">
    {name ? <>
      {!account().revision && hasGuest() && status==='idle' && <button className="plain" onClick={()=>{
        if(confirm('Copy this browser’s guest progress into your empty account? A guest copy will remain on this device.')) copyGuest();
      }}>Copy guest records</button>}
      {status==='error' && <button className="plain" onClick={retrySync}>Retry save</button>}
      <button className="plain" disabled={status==='saving'} onClick={signOut}>Log out</button>
    </> : enabled?<a className="discord" href="/api/account/login">Log in with Discord</a>:
      error?<button className="plain" onClick={()=>location.reload()}>Retry connection</button>:null}
    </div>
  </section>
}
