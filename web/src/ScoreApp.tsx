import { track } from './metrics';
import { useAccount, save as savePersonalBest, tasks, memoryOnly, useProfile } from './profile';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Stars } from './Stars';
import { BOSSES, difficulty, evaluate, type Run } from '../scoring.mjs';
import { initialRecord, recordLink } from './run';
import { downloadCard } from './downloadCard';
import { ResultCard } from './ResultCard';
import { BossSelector } from './BossSelector';
import { CountInput } from './CountInput';
import './inputs.css';

import { remember, restoreDraft, type Draft } from './draft';
const draftOf = (run: Run): Draft => ({ ...run, heals: String(run.heals), revives: String(run.revives) });

function rankingText(data: unknown): string {
  const response = data as { percentile?: { status?: string; n?: number; min_n?: number; top_percent?: number } };
  const p = response?.percentile;
  if (!p || !Number.isInteger(p.n) || p.n! < 0) throw Error('Invalid ranking response.');
  if (p.status === 'ok' && typeof p.top_percent === 'number' && p.top_percent >= 1 && p.top_percent <= 100) {
    return `Top ${p.top_percent}% of ${p.n} submitted records for this boss and challenge setting · self-reported`;
  }
  if (p.status === 'collecting' && Number.isInteger(p.min_n) && p.min_n! > 0) {
    return `Rankings unlock at ${p.min_n} records for this boss and setting (${p.n} so far).`;
  }
  throw Error('Invalid ranking response.');
}

export function ScoreApp({route=location.hash}:{route?:string}={}) {
  const [initial] = useState(initialRecord);
  const params = new URLSearchParams(route.split('?')[1]);
  const opponent = params.get('boss') ?? new URLSearchParams(location.search).get('opponent') ?? '';
  const task = params.has('task') ? tasks[Number(params.get('task'))] : undefined;
  const {best,history}=useProfile();
  const session=useAccount();
  const [saved,setSaved]=useState('');
  const savedRun=useRef<Run|null>(null);
  useEffect(()=>{
    if(savedRun.current && !history.some(entry=>entry.run===savedRun.current)){
      savedRun.current=null;
      setSaved('');
    }
  },[history]);
  useEffect(() => {
    if (initial.shared) {
      document.getElementById(initial.shared ? 'result-boss' : 'challenge')?.scrollIntoView({behavior:'instant'});
    }
  }, [initial.shared]);
  const [draft, setDraft] = useState<Draft>(() => {
    const fallback = {
    ...draftOf(initial.run),
    boss: !initial.shared && Object.hasOwn(BOSSES, opponent) ? opponent : initial.run.boss,
    heals: initial.shared ? String(initial.run.heals) : '',
    revives: initial.shared ? String(initial.run.revives) : '',
    cleared: false,
    };
    return initial.shared || initial.error ? fallback : restoreDraft(fallback,opponent);
  });
  const [record, setRecord] = useState(initial.run);
  const [source, setSource] = useState<'shared' | 'example' | 'own'>(initial.shared ? 'shared' : 'example');
  const [edited, setEdited] = useState(false);
  const canShare = source !== 'example' && !edited;
  const label = { shared: 'SHARED RECORD', example: 'EXAMPLE RECORD', own: 'YOUR VICTORY RECORD' }[source];
  const heading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState(initial.error);
  const [rank, setRank] = useState('Reveal your record to compare with the community.');
  const [pending, setPending] = useState(false);
  const [shareStatus, setShareStatus] = useState('');
  const [fallbackLink, setFallbackLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [canContribute, setCanContribute] = useState(false);
  const [contribution, setContribution] = useState('');
  const [contributing, setContributing] = useState(false);
  const revision = useRef(0);
  const busy = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const tier = difficulty(draft.boss);
  const result = evaluate(record, source === 'shared' && initial.legacy);
  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    if (source !== 'own') return;
    heading.current?.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 800px)').matches) {
      heading.current?.scrollIntoView({ block: 'start' });
    }
  }, [record, source]);

  function update(patch: Partial<Draft>) {
    revision.current += 1;
    setSaved('');
    setEdited(true);
    setFallbackLink('');
    setContribution('');
    setShareStatus('');
    const next = { ...draft, ...patch };
    setDraft(next);
    if (!initial.shared) remember(next);
    setError('');
    setCanContribute(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let run: Run;
    try {
      if (!draft.heals.trim() || !draft.revives.trim()) throw Error('Enter both counts.');
      run = { ...draft, heals: Number(draft.heals), revives: Number(draft.revives) };
      evaluate(run);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your inputs.');
      return;
    }
    if (!initial.shared) remember(draft);
    setSaved('');
    track('score_calculated',run.boss);
    setRecord(run);
    setSource('own');
    setEdited(false);
    setError('');
    setShareStatus('');
    setFallbackLink('');
    revision.current += 1;
    setCanContribute(tier.ranked);
    setContribution('');
    controller.current?.abort();
    if (!tier.ranked || location.protocol === 'file:') {
      controller.current = null;
      setPending(false);
      setCanContribute(false);
      setRank(tier.ranked ? 'Offline preview. Rankings require the live site.' : 'Practice clear · unranked');
      return;
    }
    const requestController = new AbortController();
    controller.current = requestController;
    setPending(true);
    setRank('Checking your rank…');
    const timeout = window.setTimeout(() => requestController.abort(), 15000);
    try {
      const params = new URLSearchParams({ boss: run.boss, score: String(evaluate(run).score),
        charmless: String(run.charmless), bell: String(run.bell) });
      const response = await fetch(`/api/percentile?${params}`, {
        credentials: 'same-origin', signal: requestController.signal,
      });
      if (!response.ok) throw Error('Community rankings are temporarily unavailable.');
      const text = rankingText({ percentile: await response.json() });
      if (controller.current === requestController) setRank(text);
    } catch {
      if (controller.current === requestController) {
        setRank('Ranking unavailable. Your score is ready; Reveal again to retry.');
      }
    } finally {
      clearTimeout(timeout);
      if (controller.current === requestController) setPending(false);
    }
  }

  async function contribute() {
    if (busy.current || !canContribute || !canShare) return;
    busy.current = true;
    setContributing(true);
    const run = record;
    const submittedRevision = revision.current;
    const key = JSON.stringify(run);
    // This POST owns the newest ranking for this record.
    controller.current?.abort();
    controller.current = null;
    setPending(false);
    const postController = new AbortController();
    const timeout = window.setTimeout(() => postController.abort(), 15000);
    try {
      const response = await fetch('/api/submit', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: key,
        signal: postController.signal,
      });
      if (response.status === 429) throw Error('Contribution limit reached. Keep calculating freely; save again later.');
      if (!response.ok) throw Error('Could not save. Your score and card are still available.');
      const data = await response.json();
      if (data.scoring_version !== 2 || data.score !== evaluate(run).score)
        throw Error('Scoring rules changed. Refresh before comparing this result.');
      if(data.submission==='saved')track('score_submitted',run.boss);
      const text = rankingText(data);
      if (revision.current === submittedRevision) {
        setRank(text);
        setCanContribute(false);
        setContribution(data.submission === 'duplicate'
          ? 'Already contributed within 24 hours. Not counted again.'
          : 'Record contributed. Thank you!');
      }
    } catch (cause) {
      if (revision.current === submittedRevision) setContribution(
        cause instanceof Error && cause.name !== 'AbortError' ? cause.message
          : 'Save timed out. Retry safely; identical records are counted once.');
    } finally {
      clearTimeout(timeout);
      busy.current = false;
      setContributing(false);
    }
  }

  async function share() {
    if (!canShare) return;
    const sharedRevision = revision.current;
    const link = recordLink(record, result.legacy);
    try {
      await navigator.clipboard.writeText(link);
      track('link_copied',record.boss);
      if (revision.current !== sharedRevision) return;
      setFallbackLink('');
      setShareStatus('Record link copied.');
    } catch {
      if (revision.current !== sharedRevision) return;
      setFallbackLink(link);
      setShareStatus('Copy the link below.');
    }
  }

  async function save() {
    if (saving || !canShare) return;
    setSaving(true);
    try {
      await downloadCard(record, result, rank);
      track('card_downloaded',record.boss);
      setShareStatus('Your card image is ready. Check your downloads.');
    } catch {
      setShareStatus('Could not create the image. Try copying the record link.');
    } finally { setSaving(false); }
  }

  return (
    <section id="challenge" className="workspace">
      <div className="input-panel">
        <div className="section-label"><span>01 — THE RUN</span><span>{tier.ranked ? 'REMATCH' : 'PRACTICE'}</span></div>
        <h2>How did you prevail?</h2>
        <p className="muted">Choose an opponent to see how difficulty affects your grade.</p>
        {task && opponent===draft.boss && <p className="goal"><strong>{task.title}</strong> · {task.hint}</p>}
        <form id="run-form" onSubmit={submit} aria-busy={pending}>
          <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <BossSelector value={draft.boss} onChange={boss => {track('boss_selected',boss);update({ boss, cleared: false })}} />
            <div className="tierInfo" aria-live="polite">
              <Stars count={tier.stars}/> −{tier.heal} per heal · −{tier.revive} per resurrection
              <a href="#rules">View rules ↘</a>
            </div>
            <div className="field-title">Challenge conditions <span>Recorded as separate badges</span></div>
            <label className="toggle-row">
              <div><strong>Charmless</strong><small>You returned Kuro’s Charm</small></div>
              <input type="checkbox" name="charmless" checked={draft.charmless} onChange={e => update({ charmless: e.target.checked })} />
              <span className="switch" />
            </label>
            <label className="toggle-row">
              <div><strong>Demon Bell</strong><small>The bell’s burden was active</small></div>
              <input type="checkbox" name="bell" checked={draft.bell} onChange={e => update({ bell: e.target.checked })} />
              <span className="switch" />
            </label>
            <div className="number-grid">
              <CountInput
                name="heals"
                label="Healing uses"
                hint="All healing uses, including Gourds and Pellets"
                value={draft.heals}
                max={999}
                onChange={heals => update({ heals })}
              />
              <CountInput
                name="revives"
                label="Resurrections"
                hint="Times you rose during this fight"
                value={draft.revives}
                max={99}
                onChange={revives => update({ revives })}
              />
            </div>
            <div className="field-title">Tools of the trade <span>Shown on your card; no penalty</span></div>
            <div className="check-grid">
              <label><input type="checkbox" name="prosthetic" checked={draft.prosthetic} onChange={e => update({ prosthetic: e.target.checked })} /> Prosthetic tools</label>
              <label><input type="checkbox" name="art" checked={draft.art} onChange={e => update({ art: e.target.checked })} /> Combat Arts</label>
            </div>
            <label className="confirm"><input type="checkbox" name="cleared" required checked={draft.cleared} onChange={e => update({ cleared: e.target.checked })} /> {tier.ranked ? 'I defeated this boss in Reflection of Strength.' : 'I completed this fight (unranked practice).'}</label>
            <button type="submit" className="primary" >Reveal my record <span>→</span></button>
          </fieldset>
          <p id="error" role="alert">{error}</p>
          <p className="fine">{tier.ranked ? 'Reveal calculates your grade. Only Contribute saves a clear.' : 'Practice cards can be shared. They do not enter community rankings.'}</p>
        </form>
      </div>
      <div className="output-panel">
        <div className="section-label"><span>02 — THE PROOF</span><span>{edited && source !== 'example' ? 'PREVIOUS RESULT' : label}</span></div>
        <ResultCard run={record} result={result} rank={rank} heading={heading} example={source === 'example'} />
        {source==='own' && !edited && <div className="localSave">
          {task && opponent===record.boss && <p>{task.test(record)?'Challenge complete':'Challenge missed'} · {task.title}</p>}
          {best[record.boss] && <p>Personal best · {evaluate(best[record.boss]).score}/100</p>}
          <button className="cta" disabled={!!saved} onClick={()=>{const result=savePersonalBest(record);track('progress_saved',record.boss); savedRun.current=result.run; setSaved(result.message)}}>{saved || 'Save to My progress'}</button>
          <p role="status">{session.name?(session.status==='saving'?'Saving…':session.status==='error'?'Not synced':'Account progress'):memoryOnly()?'Session only':'Stored on this browser only'} · <a href="#progress">View progress →</a></p>
        </div>}
        <div className="explanation">
          <h3>Behind your grade</h3>
          <p>100 base points − {record.heals} healing uses × {result.heal} − {record.revives} resurrections × {result.revive} = {result.score} points{result.score === 0 ? ' (minimum 0)' : ''}. Grade {result.grade}.</p>
          <p className="muted">Charmless and Demon Bell are separate challenge badges. Zero healing does not mean a no-hit run.</p>
        </div>
        {result.ranked && tier.ranked && location.protocol !== 'file:' && <div className="contribution-panel">
          <button type="button" className="primary" onClick={contribute} disabled={!canContribute || contributing || pending}>
            {contributing ? 'Contributing…' : 'Contribute this clear'}
          </button>
          <p className="fine">Only contribute a real completed rematch. Up to 60 new records per browser per hour by default; exact repeats count once within 24 hours.</p>
          <p role="status">{contribution}</p>
        </div>}
        {!canShare && <p className="fine" role="status">{source === 'example'
          ? 'Enter your clear and select Reveal to share your own card.'
          : 'Your inputs changed. Reveal the updated result to share it.'}</p>}
        <div className="share-actions">
          <button type="button" onClick={save} disabled={!canShare || saving}>{saving ? 'Creating image…' : '↓ Download card'}</button>
          {location.protocol!=='file:' && <button type="button" onClick={share} disabled={!canShare}>↗ Copy record link</button>}
        </div>
        <p role="status" className="fine">{shareStatus}</p>
        {fallbackLink && <input aria-label="Record link" readOnly value={fallbackLink} onFocus={e => e.target.select()} style={{ width: '100%' }} />}
      </div>
    </section>
  );
}