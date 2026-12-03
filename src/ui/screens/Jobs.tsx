import { useRef } from 'react';
import { formatMoney } from '../../engine/answers';
import { game, useApp } from '../store';
import { useAsync } from '../hooks';
import { hueStyle } from '../components/Fun';
import { Emoji } from '../components/Emoji';

export function Jobs() {
  const { profileId, go, notify } = useApp();
  const pid = profileId!;
  const starting = useRef(false);
  const { data } = useAsync(async () => ({ board: await game.careerBoard(pid), settings: await game.settings(), active: await game.activeRun(pid) }), [pid]);
  if (!data) return null;
  const pay = data.settings.economy.payTable;
  const sorted = [...data.board].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || Number(b.suggested) - Number(a.suggested));

  const start = async (careerId: string) => {
    if (starting.current) return;
    if (data.active && data.active.careerId !== careerId) {
      notify('Finish your current shift first.');
      go({ name: 'run', runId: data.active.id });
      return;
    }
    starting.current = true;
    try {
      const run = await game.startShift(pid, careerId);
      go({ name: 'run', runId: run.id });
    } finally {
      starting.current = false;
    }
  };

  return (
    <div className="stack">
      <h1><Emoji e="💼" /> Job board</h1>
      <p className="muted">Pick a job for a 15-task shift. Switch jobs any time for easier or harder work.</p>
      <div className="grid">
        {sorted.map((v) => (
          <div key={v.career.id} className="card hued stack" style={{ ...hueStyle(v.career.id), opacity: v.unlocked ? 1 : 0.8 }} data-testid={`career-${v.career.id}`}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <span className="emoji-badge"><Emoji e={v.career.emoji} /></span>
              <div>
                <h3 style={{ margin: 0 }}>{v.career.name}</h3>
                <div className="small muted">{v.career.blurb}</div>
              </div>
            </div>
            <div className="row">
              {v.unlocked ? <span className="pill hue">{v.career.ranks[v.rank].name}</span> : <span className="pill"><Emoji e="🔒" /> Locked</span>}
              {v.suggested && <span className="pill accent"><Emoji e="⭐" /> Suggested for you</span>}
              {v.reviewRate && <span className="pill">Mastered: review pay</span>}
            </div>
            <div className="ladder">
              {v.career.ranks.map((r, i) => (
                <div key={r.name} className={`rung ${v.unlocked && i === v.rank ? 'now' : v.unlocked && i < v.rank ? 'done' : ''}`}>
                  <span>{v.unlocked && i < v.rank ? '✔' : v.unlocked && i === v.rank ? '★' : '☆'}</span>
                  <div>
                    <div>{r.name.split(' ')[0]}</div>
                    <div className="flavour">{r.flavour}</div>
                  </div>
                  <span className="pay">{formatMoney(pay[i])}</span>
                </div>
              ))}
            </div>
            {!v.unlocked && (
              <div className="stack">
                {v.checklist.map((c) => (
                  <div key={c.skillId} className="check">
                    <span className={`mark ${c.met ? 'ok' : 'no'}`}>{c.met ? '✔' : '✗'}</span>
                    <span>{c.reason}{!c.assessed && <span className="muted"> (not assessed yet)</span>}</span>
                  </div>
                ))}
              </div>
            )}
            {v.unlocked && v.nextRank && (
              <div className="stack">
                <div className="small"><strong>Next: {v.nextRank.name}</strong></div>
                {v.nextRank.skills.map((s) => (
                  <div key={s.skillId} className="check">
                    <span className={`mark ${s.met ? 'ok' : 'no'}`}>{s.met ? '✔' : '○'}</span>
                    <span>{s.name}</span>
                  </div>
                ))}
              </div>
            )}
            {v.unlocked && (
              <button className="btn hue big" onClick={() => start(v.career.id)} data-testid={`work-${v.career.id}`}>
                {data.active?.careerId === v.career.id ? 'Continue shift' : 'Start a shift'}
              </button>
            )}
            {v.unlocked &&
              v.missions.map((m) => (
                <button
                  key={m.id}
                  className="btn mission-btn"
                  disabled={!m.available}
                  onClick={async () => {
                    if (starting.current) return;
                    starting.current = true;
                    try {
                      const run = await game.startCareerMission(pid, v.career.id, m.id);
                      go({ name: 'run', runId: run.id });
                    } finally {
                      starting.current = false;
                    }
                  }}
                  title={m.available ? '' : 'Unlocks at Senior rank'}
                >
                  <Emoji e={m.emoji} />
                  <span className="mission-text">
                    <strong>{m.name}</strong>
                    <span className="small">
                      {m.completed ? 'Replay (review pay)' : `Mission pay ${formatMoney(m.payCents)}`}
                      {!m.available && <> · <Emoji e="🔒" /> at Senior</>}
                    </span>
                  </span>
                </button>
              ))}
          </div>
        ))}
        {game.pack.capstones.map((c) => (
          <div key={c.id} className="card stack" style={{ opacity: 0.8, borderStyle: 'dashed' }}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <span className="emoji-badge"><Emoji e={c.emoji} /></span>
              <div>
                <h3 style={{ margin: 0 }}>{c.name}</h3>
                <div className="small muted">{c.blurb}</div>
              </div>
            </div>
            <span className="pill"><Emoji e="🔒" /> Master every skill to unlock</span>
          </div>
        ))}
      </div>
    </div>
  );
}
