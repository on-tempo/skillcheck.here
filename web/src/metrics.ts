export const pages:Record<string,string>={
  home:'Overview',challenge:'Skill check',guide:'Field guide',random:'Random challenge',
  tiers:'Tier maker',progress:'My progress',rules:'Scoring rules',shared:'Shared record'
};
export const events={
  page_view:'Page views',guide_view:'Guide entries opened',boss_selected:'Opponent selections',
  score_calculated:'Scores calculated',score_submitted:'New ranking submissions',
  progress_saved:'Personal save actions',login_completed:'Successful logins',
  card_downloaded:'Card exports',link_copied:'Links copied',tier_assigned:'Tier placements',
  challenge_generated:'Challenges drawn'
};
type Choice='yes'|'no'|'';
export function choice():Choice{
  try{
    if(location.protocol==='file:' || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl)return 'no';
    const value=document.cookie.split('; ').find(v=>v.startsWith('sc_metrics='))?.split('=')[1];
    return value==='yes'||value==='no'?value:'';
  }catch{return 'no'}
}
export function setChoice(value:'yes'|'no'){
  try{document.cookie='sc_metrics='+value+'; Max-Age=2592000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch{}
}
export function track(event:keyof typeof events,item=''){
  if(choice()!=='yes')return;
  try{
    void fetch('/api/analytics/event',{method:'POST',keepalive:true,referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({event,item})}).catch(()=>{});
  }catch{ /* Telemetry is optional. */ }
}
export type Day={date:string; visitors:number; views:number; scores:number};
type Ranking={id:string; count:number}[];
export type Summary={days:number;daily:Day[];visitors:number;returning:number;graders:number;savers:number;
  events:Partial<Record<keyof typeof events,{count:number;visitors:number}>>;opponents:Ranking;pages:Ranking};
export function csv(report:Summary){
  return ['date_utc,active_browsers,page_views,scores_calculated',
    ...report.daily.map(d=>[d.date,d.visitors,d.views,d.scores].join(','))].join('\r\n');
}
