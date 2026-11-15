import { formatMoney } from '../../engine/answers';
import { game, useApp } from '../store';
import { useAsync } from '../hooks';
import { hueVar } from '../components/Fun';
import { Emoji, Fx } from '../components/Emoji';

export function Home() {
  const { profileId, go } = useApp();
  const pid = profileId!;
  const { data } = useAsync(async () => {
    const [profile, inventory, badges, balance, active, punctual, lock, tx] = await Promise.all([
      game.profile(pid),
      game.inventory(pid),
      game.badges(pid),
      game.balance(pid),
      game.activeRun(pid),
      game.isPunctual(pid),
      game.db.priceLocks.get(pid),
      game.transactions(pid),
    ]);
    return { profile, inventory, badges, balance, active, punctual, lock, tx };
  }, [pid]);
  if (!data) return null;
  const items = data.inventory.map((i) => game.pack.shopItems.find((s) => s.id === i.itemId)).filter(Boolean);
  const home = items.filter((i) => i!.category === 'apartment').pop();
  const car = items.filter((i) => i!.category === 'car').pop();
  const things = items.filter((i) => i!.category !== 'apartment' && i!.category !== 'car');
  const goalItem = data.lock ? game.pack.shopItems.find((s) => s.id === data.lock!.itemKey.split('#')[0]) : undefined;

  return (
    <div className="stack">
      <div className="greeting">
        <span className="avatar"><Emoji e={data.profile.avatar} /></span>
        <div>
          <h1 style={{ margin: 0 }}>Hi, {data.profile.name}! <Emoji e="👋" /></h1>
          <span className={`pill ${data.punctual ? 'good' : 'accent'}`}><Fx>{data.punctual ? '⏰ Punctual this week: +5% pay on every shift' : '⏰ Work 4 days this week to be Punctual'}</Fx></span>
        </div>
      </div>

      {data.active && data.active.kind !== 'placement' && (
        <button className="btn accent block big" onClick={() => go({ name: 'run', runId: data.active!.id })} data-testid="resume">
          <Emoji e="▶" /> Continue your {data.active.kind === 'shift' ? 'shift' : 'mission'} ({data.active.position} / {data.active.items.length})
        </button>
      )}

      <div className="home-scene" aria-label="Your home">
        <span title={home?.name ?? 'Staying at a hostel'}><Emoji e={home?.emoji ?? '🛏️'} /></span>
        {things.slice(-14).map((t, i) => <span key={i} title={t!.name}><Emoji e={t!.emoji} /></span>)}
        <span className="spacer" />
        {car && <span title={car.name}><Emoji e={car.emoji} /></span>}
      </div>
      <p className="small muted" style={{ marginTop: -8 }}>{home ? `Home: ${home.name}` : 'You’re staying at a hostel for now. Rent an apartment from Life goals.'}</p>

      <div className="tiles">
        <button className="btn tile" style={hueVar('--c3')} onClick={() => go({ name: 'jobs' })} data-testid="go-jobs"><span className="big-emoji"><Emoji e="💼" /></span>Job board</button>
        <button className="btn tile" style={hueVar('--c4')} onClick={() => go({ name: 'shop' })} data-testid="go-shop"><span className="big-emoji"><Emoji e="🛍️" /></span>Shop</button>
        <button className="btn tile" style={hueVar('--c2')} onClick={() => go({ name: 'goals' })} data-testid="go-goals"><span className="big-emoji"><Emoji e="🎯" /></span>Life goals</button>
      </div>

      {goalItem && data.lock && (
        <div className="card sunny">
          <h3><Emoji e="🎯" /> Saving for: <Emoji e={goalItem.emoji} /> {goalItem.name}</h3>
          <div className="progress gold"><div style={{ width: `${Math.min(100, (data.balance / data.lock.lockedPriceCents) * 100)}%` }} /></div>
          <p className="small muted">{formatMoney(data.balance)} of {formatMoney(data.lock.lockedPriceCents)}</p>
        </div>
      )}

      {data.profile.savingsTracker && (
        <div className="card hued" style={hueVar('--c5')}>
          <h3><Emoji e="🧾" /> Savings tracker</h3>
          <table className="data">
            <tbody>
              {data.tx.filter((t) => t.amountCents !== 0).slice(0, 8).map((t) => (
                <tr key={t.id}>
                  <td className="small">{new Date(t.ts).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</td>
                  <td>{{ shift: 'Shift pay', mission: 'Mission pay', bonus: 'Bonus', purchase: 'Bought', reserve: 'Set aside for a goal', release: 'Money back' }[t.kind]}</td>
                  <td style={{ textAlign: 'right', color: t.amountCents > 0 ? 'var(--good)' : 'var(--ink-2)' }}>{t.amountCents > 0 ? '+' : ''}{formatMoney(t.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card hued" style={hueVar('--c6')}>
        <h3><Emoji e="🏅" /> Badge wall</h3>
        {data.badges.length === 0 ? (
          <p className="muted">Finish shifts to earn promotions and awards.</p>
        ) : (
          <div className="badges">{data.badges.map((b) => <span key={b.id} className="pill accent"><Fx>{b.label}</Fx></span>)}</div>
        )}
        <div className="row" style={{ marginTop: 10 }}>
          {game.pack.capstones.map((c) => (
            <span key={c.id} className="pill" title={c.blurb}><Emoji e="🔒" /> <Emoji e={c.emoji} /> {c.name}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
