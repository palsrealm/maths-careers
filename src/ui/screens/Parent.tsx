import { useState } from 'react';
import { formatAnswer, formatMoney } from '../../engine/answers';
import type { Item } from '../../engine/types';
import { game, useApp } from '../store';
import { useAsync } from '../hooks';
import { Emoji } from '../components/Emoji';

export function Parent() {
  const [ok, setOk] = useState(false);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const { data: settings } = useAsync(() => game.settings());
  if (!settings) return null;
  if (!ok && settings.pinHash) {
    return (
      <div className="card stack" style={{ maxWidth: 380, margin: '40px auto', width: '100%' }}>
        <h2>Parents</h2>
        <p className="muted small">Enter your 4-digit PIN.</p>
        <input className="text pin" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} data-testid="pin" />
        {err && <p className="small" style={{ color: 'var(--bad)' }}>{err}</p>}
        <button className="btn primary" onClick={async () => ((await game.checkPin(pin)) ? setOk(true) : setErr('Wrong PIN'))}>Open</button>
      </div>
    );
  }
  return <ParentPanel needsPin={!settings.pinHash} />;
}

function ParentPanel({ needsPin }: { needsPin: boolean }) {
  const { profileId, setProfile, go, notify, refresh } = useApp();
  const { data: profiles, reload } = useAsync(() => game.listProfiles());
  const [sel, setSel] = useState<string | null>(profileId);
  const [newPin, setNewPin] = useState('');
  const pid = sel ?? profiles?.[0]?.id ?? null;

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ margin: 0 }}>Parent screen</h1>
        <span className="spacer" />
        <button className="btn" onClick={() => go(profileId ? { name: 'home' } : { name: 'profiles' })}>Back to game</button>
      </div>
      {needsPin && (
        <div className="card stack">
          <h3>Set a PIN</h3>
          <p className="small muted">The PIN keeps kids out of this screen. It is not security.</p>
          <div className="row">
            <input className="text pin" style={{ maxWidth: 160 }} inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} />
            <button className="btn primary" disabled={newPin.length !== 4} onClick={async () => { await game.setPin(newPin); notify('PIN set'); refresh(); }}>Save PIN</button>
          </div>
        </div>
      )}
      <div className="card stack">
        <h3>Profiles</h3>
        <div className="row">
          {profiles?.map((p) => (
            <button key={p.id} className={`btn ${p.id === pid ? 'selected' : ''}`} onClick={() => setSel(p.id)}><Emoji e={p.avatar} /> {p.name}</button>
          ))}
        </div>
        <ImportExport pid={pid} onChange={() => { reload(); refresh(); }} />
      </div>
      {pid && <ChildReport key={pid} pid={pid} onDeleted={() => { setProfile(null); setSel(null); reload(); }} />}
      <SettingsEditor />
    </div>
  );
}

function ImportExport({ pid, onChange }: { pid: string | null; onChange(): void }) {
  const { notify } = useApp();
  return (
    <div className="row">
      <button
        className="btn"
        disabled={!pid}
        onClick={async () => {
          const json = await game.exportProfile(pid!);
          const p = await game.profile(pid!);
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
          a.download = `maths-careers-${p.name}-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(a.href);
        }}
      >
        <Emoji e="⬇" /> Export backup
      </button>
      <label className="btn">
        <Emoji e="⬆" /> Import backup
        <input
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const text = await f.text();
            const name = JSON.parse(text)?.profile?.name ?? 'this profile';
            if (!confirm(`Import will replace ${name}'s progress on this device. Continue?`)) return;
            try {
              await game.importProfile(text);
              notify('Backup imported');
              onChange();
            } catch (err) {
              notify((err as Error).message);
            }
          }}
        />
      </label>
    </div>
  );
}

function ChildReport({ pid, onDeleted }: { pid: string; onDeleted(): void }) {
  const { go, notify, refresh, setProfile } = useApp();
  const [replay, setReplay] = useState<{ item: Item; response: string; ms: number } | null>(null);
  const { data, reload } = useAsync(async () => {
    const [profile, states, report, attempts, balance, board] = await Promise.all([game.profile(pid), game.states(pid), game.sessionsReport(pid), game.recentAttempts(pid, 40), game.balance(pid), game.careerBoard(pid)]);
    return { profile, states, report, attempts, balance, board };
  }, [pid]);
  if (!data) return null;
  const { profile, states, report } = data;
  const skills = [...game.pack.skills].sort((a, b) => b.grade - a.grade || a.strand.localeCompare(b.strand));
  const statusPill = (s: string) => <span className={`pill ${s === 'mastered' ? 'good' : s === 'presumed' ? 'primary' : s === 'learning' ? 'accent' : ''}`}>{s}</span>;
  const answersText = Object.entries(profile.interestAnswers)
    .map(([q, ids]) => {
      const question = game.pack.story.interestQuestions.find((x) => x.id === q);
      return `${question?.question.replace(/\?.*$/, '?') ?? q} ${ids.map((id) => question?.options.find((o) => o.id === id)?.label ?? id).join(', ')}`;
    })
    .join(' · ');

  return (
    <>
      <div className="card stack">
        <div className="row">
          <h2 style={{ margin: 0 }}><Emoji e={profile.avatar} /> {profile.name}</h2>
          <span className="spacer" />
          <span className="pill accent">Wallet {formatMoney(data.balance)}</span>
        </div>
        <h3>Sessions per week</h3>
        {report.trialStartAt ? (
          <p className="small muted">Trial started {new Date(report.trialStartAt).toLocaleDateString('en-CA')}. Week 3 target: 3 or more unprompted sessions.</p>
        ) : (
          <div className="row">
            <p className="small muted" style={{ margin: 0 }}>Trial not started. Weeks count from the profile’s creation until you start it.</p>
            <button className="btn" onClick={async () => { await game.updateProfile(pid, { trialStartAt: Date.now() }); reload(); }}>Start the 3-week trial today</button>
          </div>
        )}
        <table className="data">
          <thead><tr><th>Week</th><th>Sessions</th><th>Unprompted</th></tr></thead>
          <tbody>
            {report.weeks.length === 0 && <tr><td colSpan={3} className="muted">No sessions yet</td></tr>}
            {report.weeks.map((w) => <tr key={w.week}><td>{w.week}</td><td>{w.total}</td><td><strong>{w.unprompted}</strong></td></tr>)}
          </tbody>
        </table>
        <h3>Last 7 days: did you ask them to play?</h3>
        <table className="data">
          <tbody>
            {report.recent.length === 0 && <tr><td className="muted">No sessions in the last 7 days</td></tr>}
            {report.recent.map((s) => (
              <tr key={s.id}>
                <td>{new Date(s.startedAt).toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td>{Math.max(1, Math.round((s.lastActiveAt - s.startedAt) / 60000))} min</td>
                <td>
                  <label className="row" style={{ gap: 6 }}>
                    <input type="checkbox" checked={s.promptedByParent} onChange={async (e) => { await game.tagSession(s.id, e.target.checked); reload(); }} />
                    I asked them
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card stack">
        <h3>Placement and interests</h3>
        <p className="small">Placement: <strong>{profile.placementPhase === 'done' ? 'complete' : profile.placementPhase === 'inShift' ? 'round 1 done; other skills are being checked in shifts' : profile.placementPhase}</strong> · {data.board.filter((c) => c.unlocked).map((c) => `${c.career.emoji} ${c.career.ranks[c.rank].name}`).join(', ') || 'no careers yet'}</p>
        <p className="small">Interests: {answersText || '—'}</p>
        <div className="row">
          <button
            className="btn"
            onClick={async () => {
              if (!confirm('Re-run placement now? It can raise or lower skills that are not mastered yet. Mastered skills and ranks stay.')) return;
              setProfile(pid);
              const run = await game.startPlacementSitting(pid, 'rerun');
              refresh();
              go({ name: 'run', runId: run.id });
            }}
          >
            Re-run placement
          </button>
          <button className="btn" onClick={async () => { const n = prompt('New name', profile.name); if (n) { await game.updateProfile(pid, { name: n }); reload(); } }}>Rename</button>
          <button className="btn danger" onClick={async () => { if (confirm(`Reset all of ${profile.name}'s progress? Export a backup first if you want to keep it.`)) { await game.resetProfile(pid); notify('Profile reset'); reload(); refresh(); } }}>Reset</button>
          <button className="btn danger" onClick={async () => { if (confirm(`Delete ${profile.name}? This cannot be undone.`)) { await game.deleteProfile(pid); onDeleted(); } }}>Delete</button>
        </div>
      </div>

      <div className="card stack">
        <h3>Skill map</h3>
        <table className="data">
          <thead><tr><th>Skill</th><th>Status</th><th>Last seen</th><th>Recent</th></tr></thead>
          <tbody>
            {skills.map((s) => {
              const st = states[s.id];
              return (
                <tr key={s.id}>
                  <td>{s.name}<div className="small muted">{s.grade === 4 ? s.strand : `Foundation (grade ${s.grade})`}</div></td>
                  <td>{statusPill(st?.status ?? 'unseen')}</td>
                  <td className="small">{st?.lastSeenAt ? new Date(st.lastSeenAt).toLocaleDateString('en-CA') : '—'}</td>
                  <td>{st?.recent.map((a, i) => <span key={i}>{a.correct ? '✔' : '✗'}</span>)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card stack">
        <h3>Recent answers (tap to replay)</h3>
        {replay && (
          <div className="card soft stack">
            <strong>{replay.item.prompt.text}</strong>
            <span className="small">Answer: {formatAnswer(replay.item.answer, replay.item.choices)} · Child answered: {replay.response} · {(replay.ms / 1000).toFixed(1)} s</span>
            <button className="btn small" onClick={() => setReplay(null)}>Close</button>
          </div>
        )}
        <table className="data">
          <tbody>
            {data.attempts.map((a) => (
              <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => setReplay({ item: game.replay(a.skillId, a.difficulty, a.seed), response: a.response ? formatAnswer(a.response) : '—', ms: a.responseMs })}>
                <td>{a.correct ? '✔' : '✗'}</td>
                <td>{game.graph.byId.get(a.skillId)?.name}</td>
                <td className="small muted">{a.slot}{a.isRetry ? ' (retry)' : ''}</td>
                <td className="small">{(a.responseMs / 1000).toFixed(1)} s{a.readAloudUsed ? <Emoji e="🔈" /> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SettingsEditor() {
  const { notify } = useApp();
  const { data, reload } = useAsync(() => game.settings());
  const [draft, setDraft] = useState<Record<string, string>>({});
  if (!data) return null;
  const e = data.economy;
  const fields: [string, string, number][] = [
    ['junior', 'Junior pay ($/shift)', e.payTable[0] / 100],
    ['mid', 'Mid pay ($/shift)', e.payTable[1] / 100],
    ['senior', 'Senior pay ($/shift)', e.payTable[2] / 100],
    ['master', 'Master pay ($/shift)', e.payTable[3] / 100],
    ['review', 'Review rate ($/shift)', e.reviewRateCents / 100],
    ['cap', 'Daily cap (shifts of best wage)', e.dailyCapShifts],
    ['inflation', 'Inflation (% per 30 days)', e.inflationPctPer30Days],
  ];
  const val = (k: string, d: number) => (draft[k] ?? String(d));
  return (
    <div className="card stack">
      <h3>Tuning (for the trial)</h3>
      <p className="small muted">Changes apply from now on. Prices are recalculated from the inflation rate.</p>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        {fields.map(([k, label, d]) => (
          <label key={k} className="stack small">
            {label}
            <input className="text" inputMode="decimal" value={val(k, d)} onChange={(ev) => setDraft({ ...draft, [k]: ev.target.value })} />
          </label>
        ))}
      </div>
      <button
        className="btn primary"
        onClick={async () => {
          const bad = fields.filter(([k, , d]) => !Number.isFinite(Number(val(k, d))) || Number(val(k, d)) < 0).map(([, label]) => label);
          if (bad.length) {
            notify(`Please enter a number for: ${bad.join(', ')}`);
            return;
          }
          const num = (k: string, d: number) => Number(val(k, d));
          await game.saveSettings({
            economy: {
              ...e,
              payTable: [num('junior', e.payTable[0] / 100), num('mid', e.payTable[1] / 100), num('senior', e.payTable[2] / 100), num('master', e.payTable[3] / 100)].map((x) => Math.round(x * 100)),
              reviewRateCents: Math.round(num('review', e.reviewRateCents / 100) * 100),
              dailyCapShifts: num('cap', e.dailyCapShifts),
              inflationPctPer30Days: num('inflation', e.inflationPctPer30Days),
            },
          });
          setDraft({});
          reload();
          notify('Settings saved');
        }}
      >
        Save settings
      </button>
    </div>
  );
}
