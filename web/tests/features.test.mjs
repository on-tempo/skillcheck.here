import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE as run, recordLink, initialRecord } from '../src/run.ts';
import { BOSSES, difficulty, evaluate } from '../scoring.mjs';
import entries from '../src/field.json' with { type:'json' };

const storage = () => {
  const values = new Map();
  return { getItem:k=>values.get(k)??null, setItem:(k,v)=>values.set(k,v) };
};
globalThis.localStorage=storage();
globalThis.sessionStorage=storage();
const p=await import('../src/profile.ts');
const profile=()=>JSON.parse(p.exportProfile()).profile;

test('all illustrated fights have one scoring entry',()=>{
  assert.equal(entries.length,121);
  assert.equal(new Set(entries.map(e=>e.sheet+'-'+e.tile)).size,121);
  assert.deepEqual(p.fights.map(e=>e.boss).sort(),Object.keys(BOSSES).sort());
  assert.equal(p.fights.length,56);
  assert.equal(p.fights.filter(e=>difficulty(e.boss).ranked).length,14);
  for(const boss of Object.keys(BOSSES)){
    const {heal,revive}=difficulty(boss);
    assert.equal(evaluate({...run,boss,revives:1}).score,100-2*heal-revive);
  }
});
test('lower scores stay in history and do not replace best',()=>{
  p.save(run);
  p.save({...run,heals:5});
  const {history,best}=profile();
  assert.equal(history.length,2);
  assert.equal(history[0].run.heals,5);
  assert.deepEqual(best.isshin,run);
  assert.ok(p.sameChallenge(run,history[0].run));
  for(const change of [{bell:true},{charmless:true},{boss:'genichiro'}]){
    assert.ok(!p.sameChallenge(run,{...run,...change}));
  }
});
test('backup restores checklist, history and tiers after separate resets',()=>{
  p.save(run);
  p.place('isshin','S');
  p.check('genichiro');
  const backup=p.exportProfile();
  p.resetProgress();
  assert.equal(profile().tiers.isshin,'S');
  p.clearBoard();
  assert.deepEqual(profile().tiers,{});
  p.prepareImport(backup).restore();
  assert.equal(p.exportProfile(),backup);
  assert.throws(()=>p.prepareImport(backup.replace('"S"','"X"')));
  assert.throws(()=>p.prepareImport(backup.replace('"heals": 2','"heals": -1')));
  assert.equal(p.exportProfile(),backup);
});
test('failed import leaves the active profile intact',()=>{
  const job=p.prepareImport(p.exportProfile());
  p.check('isshin');
  const before=p.exportProfile();
  const old=localStorage;
  globalThis.localStorage={setItem(){throw Error('quota')}};
  try {assert.throws(()=>job.restore());assert.equal(p.exportProfile(),before)}
  finally {globalThis.localStorage=old}
});
test('old best records migrate without invented timestamps',async()=>{
  globalThis.localStorage=storage();
  localStorage.setItem('skillcheck.profile.v3',JSON.stringify({best:{isshin:run},clears:{},tiers:{}}));
  const old=await import('../src/profile.ts?legacy');
  assert.deepEqual(JSON.parse(old.exportProfile()).profile.history,[{run,at:null,version:2}]);
});
test('random rerolls never repeat and goals enforce their limits',()=>{
  for(const size of [14,p.tasks.length]){
    for(let i=0;i<size;i++) for(const n of [0,.5,.999999]){
      const next=p.nextChoice(i,size,()=>n);
      assert.ok(next>=0 && next<size && next!==i);
    }
  }
  assert.deepEqual(p.tasks.map(t=>t.test(run)),[false,true,true,true]);
  assert.ok(p.tasks.every(t=>t.test({...run,heals:0})));
  assert.ok(p.tasks.every(t=>!t.test({...run,heals:3,revives:1,art:true})));
});
test('draft survives reload including blank controls, respecting explicit opponents',async()=>{
  const draft={...run,heals:'',revives:'1'};
  const fallback={...draft,boss:'genichiro'};
  (await import('../src/draft.ts')).remember(draft);
  const {restoreDraft}=await import('../src/draft.ts?reload');
  assert.deepEqual(restoreDraft(fallback,''),draft);
  assert.deepEqual(restoreDraft(fallback,'genichiro'),fallback);
});
test('both share formats round trip',()=>{
  globalThis.location=new URL('https://skillcheck.here/');
  for(const legacy of [true,false]){
    location.href=recordLink(run,legacy);
    const record=initialRecord();
    assert.deepEqual(record.run,run);
    assert.equal(record.shared,true);
    assert.equal(Boolean(record.legacy),legacy);
  }
});

test('cloud saves serialize, isolate guest data and retain failed edits',async()=>{
  globalThis.localStorage=storage();
  globalThis.location=new URL('https://skillcheck.here/');
  localStorage.setItem('skillcheck.profile.v3',JSON.stringify({best:{isshin:run},clears:{isshin:true},tiers:{}}));
  const guest=localStorage.getItem('skillcheck.profile.v3');
  const cloud=await import('../src/profile.ts?account');
  const old=globalThis.fetch;
  const writes=[];
  try{
    globalThis.fetch=async (url,options)=>{
      if(url==='/api/account')return Response.json({name:'Player',csrf:'mock',revision:0,profile:null});
      writes.push(JSON.parse(options.body));
      return writes.length===3?new Response('',{status:409}):Response.json({revision:writes.length});
    };
    await cloud.startAccount();
    assert.equal(JSON.parse(cloud.exportProfile()).profile.history.length,0);
    cloud.copyGuest();
    cloud.place('isshin','S');
    await new Promise(r=>setImmediate(r));
    assert.deepEqual(writes.map(w=>w.revision),[0,1]);
    assert.equal(writes[1].profile.history.length,1);
    assert.equal(writes[1].profile.tiers.isshin,'S');
    cloud.place('isshin','B');
    await new Promise(r=>setImmediate(r));
    assert.equal(cloud.account().status,'error');
    assert.equal(JSON.parse(cloud.exportProfile()).profile.tiers.isshin,'B');
    assert.equal(localStorage.getItem('skillcheck.profile.v3'),guest);
  }finally{globalThis.fetch=old}
});

test('analytics stays off until consent, strips shared state and exports daily counts',async()=>{
  const old=globalThis.fetch;
  const calls=[];
  globalThis.location=new URL('https://skillcheck.here/#v=2&heals=1');
  globalThis.document={cookie:''};
  try{
    const {track,setChoice,csv}=await import('../src/metrics.ts');
    globalThis.fetch=async (url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return new Response()};
    track('page_view','shared');
    assert.equal(calls.length,0);
    setChoice('yes');
    track('page_view','shared');
    assert.deepEqual(calls,[['/api/analytics/event',{event:'page_view',item:'shared'}]]);
    setChoice('no');
    track('page_view','guide');
    assert.equal(calls.length,1);
    assert.equal(csv({daily:[{date:'2026-12-01',visitors:4,views:6,scores:3}]}),
      'date_utc,active_browsers,page_views,scores_calculated\r\n2026-12-01,4,6,3');
  }finally{globalThis.fetch=old;delete globalThis.document}
});
