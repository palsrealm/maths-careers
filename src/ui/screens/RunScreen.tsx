import { useCallback, useEffect, useRef, useState } from 'react';
import type { Response } from '../../engine/types';
import { formatAnswer, formatMoney } from '../../engine/answers';
import type { AnswerResult, CompletionResult } from '../../game/game';
import type { ShiftRow } from '../../game/db';
import { game, useApp } from '../store';
import { useSpeech } from '../hooks';
import { AnswerInput } from '../components/AnswerInput';
import { Visual } from '../components/Visual';
import { Confetti, hueStyle } from '../components/Fun';
import { Emoji, Fx } from '../components/Emoji';

const PRAISE = ['⭐ Nice work!', '🎉 You got it!', '💪 Great job!', '🌟 Spot on!', '🚀 Awesome!', '✨ Brilliant!'];

export function RunScreen({ runId }: { runId: string }) {
  const { go, refresh } = useApp();
  const [run, setRun] = useState<ShiftRow>();
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<CompletionResult | null>(null);
  const shownAt = useRef(performance.now());
  const readAloud = useRef(false);
  const pendingNext = useRef<ShiftRow | null>(null);
  const { speak, speaking, supported, endedAt } = useSpeech();

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const finish = useCallback(async () => {
    setBusy(true);
    try {
      const res = await game.complete(runId);
      setDone(res);
    } finally {
      setBusy(false);
      refresh();
    }
  }, [runId, refresh]);

  // Load the run and repair it: a run whose last answer was saved but never completed is
  // completed now; a slot left without an item gets one.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const r = await game.repairRun(runId);
      if (!live) return;
      if (!r || r.status !== 'inProgress') return setGone(true);
      setRun(r);
      if (r.position >= r.items.length) void finish();
    })();
    return () => {
      live = false;
    };
  }, [runId, finish]);

  const cur = run?.items[run.position];
  useEffect(() => {
    shownAt.current = performance.now();
    readAloud.current = false;
    endedAt.current = null;
  }, [cur?.item?.seed, run?.position, endedAt]);

  const submit = useCallback(
    async (r: Response) => {
      if (!run || busy) return;
      setBusy(true);
      try {
        const start = readAloud.current && endedAt.current ? endedAt.current : shownAt.current;
        const ms = Math.max(0, Math.round(performance.now() - start));
        const res = await game.answer(run.id, r, ms, readAloud.current);
        const next = await game.run(run.id);
        const placement = cur?.slot === 'placement';
        if (res.correct || placement) {
          setFeedback({ ...res, explanation: [] });
          timer.current = setTimeout(() => {
            setFeedback(null);
            setRun(next);
            if (res.finished) void finish();
          }, placement ? 500 : 800);
        } else {
          setFeedback(res);
          setRun({ ...next, position: next.position - 1 });
          pendingNext.current = next;
        }
      } catch {
        // The run changed elsewhere (stopped, finished in another tab): reload it.
        const fresh = await game.repairRun(run.id);
        if (!fresh || fresh.status !== 'inProgress') setGone(true);
        else setRun(fresh);
      } finally {
        setBusy(false);
      }
    },
    [run, busy, cur?.slot, endedAt, finish],
  );
  const acknowledge = () => {
    const next = pendingNext.current;
    const wasFinished = feedback?.finished;
    setFeedback(null);
    if (next) setRun(next);
    pendingNext.current = null;
    if (wasFinished) void finish();
  };

  if (done) return <Completion run={run!} result={done} onHome={() => go({ name: 'home' })} onJobs={() => go({ name: 'jobs' })} />;
  if (gone) {
    return (
      <div className="card stack center">
        <p>This one is already finished.</p>
        <button className="btn primary" onClick={() => go({ name: 'home' })}>Home</button>
      </div>
    );
  }
  if (!run || !cur?.item) return <div className="card">Loading…</div>;

  const career = game.pack.careers.find((c) => c.id === run.careerId);
  const answered = run.items.filter((i) => i.answered).length;
  const total = run.items.length;
  const isPlacement = run.kind === 'placement';
  const title = isPlacement
    ? `${game.pack.story.guideEmoji} Career guide ${game.pack.story.guideName}`
    : run.kind === 'shift'
      ? `${career?.emoji} ${career?.ranks[run.rankIndex].name}`
      : run.kind === 'careerMission'
        ? `${career?.missions.find((m) => m.id === run.missionId)?.emoji} ${career?.missions.find((m) => m.id === run.missionId)?.name}`
        : `${game.pack.lifeMissions.find((m) => m.id === run.missionId)?.emoji} ${game.pack.lifeMissions.find((m) => m.id === run.missionId)?.name}`;

  return (
    <div className="run" style={hueStyle(run.careerId)}>
      <div className="row">
        <h2 style={{ margin: 0 }}><Fx>{title}</Fx></h2>
        <span className="spacer" />
        {!isPlacement && <span className="pill hue">{game.slotLabel(cur.slot)}</span>}
        <span className="pill">{isPlacement ? `Question ${answered + 1}` : `${Math.min(answered + 1, total)} / ${total}`}</span>
      </div>
      {!isPlacement && <div className="progress"><div style={{ width: `${(answered / total) * 100}%` }} /></div>}
      {isPlacement && run.position === 0 && (
        <div className="guide-row">
          <span className="big-emoji float"><Emoji e={game.pack.story.guideEmoji} /></span>
          <div className="speech">{game.pack.story.guideName}: “Let’s see what you can already do. Some questions are easy and some are hard. Just try your best!”</div>
        </div>
      )}
      {cur.intro && (
        <div className="guide-row">
          <span className="big-emoji"><Emoji e={career?.emoji ?? game.pack.lifeMissions.find((m) => m.id === run.missionId)?.emoji ?? game.pack.story.guideEmoji} /></span>
          <div className="speech">{cur.intro}</div>
        </div>
      )}
      <div className="card hued question-card stack">
        <div className="prompt-wrap">
          {supported && (
            <button
              className="btn read-aloud"
              aria-label="Read aloud"
              onClick={() => {
                readAloud.current = true;
                speak(cur.item!.prompt.text);
              }}
            >
              <Emoji e={speaking ? '🔊' : '🔈'} />
            </button>
          )}
          <div className="prompt" data-testid="prompt">{cur.item.prompt.text}</div>
        </div>
        {cur.item.prompt.visual && (
          <div className="visual">
            <Visual v={cur.item.prompt.visual} />
          </div>
        )}
      </div>
      {feedback ? (
        <div className={`feedback ${feedback.correct || isPlacement || cur.slot === 'placement' ? 'good' : 'bad'}`} data-testid="feedback">
          {isPlacement || cur.slot === 'placement' ? (
            <strong>Thanks! Next one…</strong>
          ) : feedback.correct ? (
            <>
              <Confetti count={cur.isRetry ? 50 : 30} />
              <strong><Fx>{cur.isRetry ? '🛠️ Fixed it!' : PRAISE[(run.position + answered) % PRAISE.length]}</Fx></strong>
            </>
          ) : (
            <>
              <strong><Emoji e="🤔" /> Not quite. The answer is {formatAnswer(feedback.correctAnswer, cur.item.choices)}.</strong>
              <ol>{feedback.explanation.map((s, i) => <li key={i}>{s}</li>)}</ol>
              {feedback.requeued && <p className="small muted">You’ll get another one like this soon.</p>}
              <button className="btn primary big" onClick={acknowledge} data-testid="got-it">Got it <Emoji e="👍" /></button>
            </>
          )}
        </div>
      ) : (
        <AnswerInput item={cur.item} disabled={busy} onSubmit={submit} />
      )}
      {(run.kind === 'lifeMission' || run.kind === 'careerMission' || (run.kind === 'placement' && game.isRerun(run))) && !feedback && !busy && (
        <button
          className="btn ghost small"
          onClick={async () => {
            setBusy(true);
            await game.abandonRun(run.id);
            refresh();
            go({ name: run.kind === 'lifeMission' ? 'goals' : run.kind === 'placement' ? 'parent' : 'jobs' });
          }}
        >
          {run.kind === 'placement' ? 'Stop the re-run (keep the old placement)' : 'Stop mission'}{run.kind === 'lifeMission' && run.reservedCents ? ` (get ${formatMoney(run.reservedCents)} back)` : ''}
        </button>
      )}
    </div>
  );
}

function Completion({ run, result, onHome, onJobs }: { run: ShiftRow; result: CompletionResult; onHome(): void; onJobs(): void }) {
  const p = result.payslip;
  const career = game.pack.careers.find((c) => c.id === run.careerId);
  if (run.kind === 'placement') {
    return (
      <div className="card hero celebrate stack" data-testid="placement-done">
        <Confetti />
        <div className="big-emoji"><Emoji e={game.pack.story.guideEmoji} /></div>
        <h2>Thanks! I found some jobs for you.</h2>
        {result.unlocked.length > 0 && (
          <p>
            You can start as:{' '}
            <Fx>{result.unlocked.map((id) => game.pack.careers.find((c) => c.id === id)!).map((c) => `${c.emoji} ${c.name}`).join(', ')}</Fx>
          </p>
        )}
        <p className="muted small">I’ll check your other skills during your first shifts.</p>
        <button className="btn primary big" onClick={onJobs}>See the job board <Emoji e="💼" /></button>
      </div>
    );
  }
  return (
    <div className="stack" style={hueStyle(run.careerId)}>
      <Confetti count={result.promotions.length || result.purchased ? 120 : 60} />
      {result.promotions.map((pr) => (
        <div key={pr.rankName} className="card center celebrate">
          <div className="big-emoji"><Emoji e="🎉" /></div>
          <h2>Promotion! You are now a {pr.rankName}.</h2>
          <p>More pay every shift.</p>
        </div>
      ))}
      {result.unlocked.length > 0 && (
        <div className="card center celebrate">
          <div className="big-emoji"><Emoji e="🔓" /></div>
          <h3>New job unlocked: {result.unlocked.map((id) => game.pack.careers.find((c) => c.id === id)!.name).join(', ')}</h3>
        </div>
      )}
      {result.purchased && (
        <div className="card center celebrate">
          <div className="big-emoji"><Emoji e="🔑" /></div>
          <h2>You bought: {result.purchased}!</h2>
        </div>
      )}
      {p && (
        <div className="card hued payslip" data-testid="payslip">
          <h2><Emoji e="🧾" /> Payslip</h2>
          <p className="muted"><Emoji e={career?.emoji} /> {run.kind === 'shift' ? career?.ranks[run.rankIndex].name : 'Mission'} · {p.firstTryCorrect} of {p.firstTryTotal} right first try</p>
          {run.items.some((i) => i.isRetry && i.answered?.correct) && (
            <p className="small">{'✔'.repeat(run.items.filter((i) => i.isRetry && i.answered?.correct).length)} Fixed it! You got {run.items.filter((i) => i.isRetry && i.answered?.correct).length === 1 ? 'a second try' : 'second tries'} right.</p>
          )}
          <div className="line"><span>{p.reviewRate ? 'Review rate (you’ve mastered this job!)' : 'Base wage'}</span><span>{formatMoney(p.baseCents)}</span></div>
          {p.accuracyBonusCents > 0 && <div className="line"><span>Accuracy bonus</span><span>+{formatMoney(p.accuracyBonusCents)}</span></div>}
          {p.punctualBonusCents > 0 && <div className="line"><span>Punctual bonus <Emoji e="⏰" /></span><span>+{formatMoney(p.punctualBonusCents)}</span></div>}
          {p.cappedCents > 0 && <div className="line"><span>Paid out for today</span><span>−{formatMoney(p.cappedCents)}</span></div>}
          <div className="line total"><span>You earned</span><span>{formatMoney(p.paidCents)}</span></div>
          {p.reviewRate && <p className="small muted">Try a new job or a higher rank for full pay.</p>}
          {p.cappedCents > 0 && <p className="small muted">You’ve earned today’s maximum. Shifts still count for learning.</p>}
        </div>
      )}
      {result.badges.filter((b) => !result.promotions.some((x) => x.rankName === b)).map((b) => (
        <div key={b} className="card center celebrate"><div className="big-emoji"><Emoji e="🏅" /></div><h3><Fx>{b}</Fx></h3></div>
      ))}
      <div className="row">
        <button className="btn primary big" onClick={onJobs}><Emoji e="💼" /> Back to the job board</button>
        <button className="btn big" onClick={onHome}><Emoji e="🏠" /> Home</button>
      </div>
    </div>
  );
}
