import { useRef } from 'react';
import { formatMoney } from '../../engine/answers';
import { game, useApp } from '../store';
import { useAsync } from '../hooks';
import { hueVar } from '../components/Fun';
import { Emoji } from '../components/Emoji';

export function Shop() {
  const { profileId, notify, refresh } = useApp();
  const pid = profileId!;
  const inFlight = useRef(false);
  const { data } = useAsync(async () => {
    const shop = await game.shop(pid);
    const prices = Object.fromEntries(await Promise.all(shop.listings.map(async (l) => [l.key, await game.priceFor(pid, l.key)] as const)));
    return { ...shop, prices };
  }, [pid]);
  if (!data) return null;
  const treats = data.listings.filter((l) => l.item.kind === 'treat');
  const wish = data.listings.filter((l) => l.item.kind === 'wishlist');

  const buy = async (key: string, name: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const r = await game.buy(pid, key);
      notify(r.ok ? `You bought ${name}!` : r.reason ?? 'Could not buy');
    } finally {
      inFlight.current = false;
      refresh();
    }
  };

  const card = (l: (typeof data.listings)[number]) => {
    const price = data.prices[l.key] ?? l.priceCents;
    const locked = data.lock?.itemKey === l.key;
    const owned = data.owned.includes(l.key);
    const short = price - data.balance;
    return (
      <div key={l.key} className="card hued stack" style={hueVar(l.item.kind === 'wishlist' ? '--c4' : '--c6')} data-testid={`item-${l.item.id}`}>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <span className="emoji-badge"><Emoji e={l.item.emoji} /></span>
          <div>
            <strong>{l.name}</strong>
            <div className="row" style={{ gap: 6 }}>
              <span className="pill accent">{formatMoney(price)}</span>
              {l.previousModel && <span className="pill good">Last model: now {formatMoney(l.priceCents)}</span>}
              {locked && <span className="pill primary"><Emoji e="🔒" /> Price locked</span>}
              {owned && <span className="pill">Owned</span>}
            </div>
          </div>
        </div>
        <div className="row">
          <button className="btn good" disabled={short > 0} onClick={() => buy(l.key, l.name)}><Emoji e="🛒" /> Buy</button>
          {l.item.kind === 'wishlist' && !locked && short > 0 && (
            <button
              className="btn"
              onClick={async () => {
                await game.setSavingsGoal(pid, l.key);
                notify(`Saving for ${l.name}. Price locked!`);
                refresh();
              }}
            >
              <Emoji e="🎯" /> Save for this
            </button>
          )}
          {short > 0 && <span className="small muted">{formatMoney(short)} more</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="stack">
      <h1><Emoji e="🛍️" /> Shop</h1>
      <p className="muted">Treats are quick rewards. Wishlist items take a few days of saving. Set one as your savings goal to lock its price.</p>
      <h2><Emoji e="💖" /> Wishlist</h2>
      <div className="grid">{wish.map(card)}</div>
      <h2><Emoji e="🍭" /> Treats</h2>
      <div className="grid">{treats.map(card)}</div>
    </div>
  );
}

export function Goals() {
  const { profileId, go, notify, refresh } = useApp();
  const pid = profileId!;
  const starting = useRef(false);
  const { data } = useAsync(async () => ({ goals: await game.lifeGoals(pid), balance: await game.balance(pid), active: await game.activeRun(pid) }), [pid]);
  if (!data) return null;
  const start = async (missionId: string, key?: string) => {
    if (starting.current) return;
    if (data.active) {
      notify('Finish what you started first.');
      go({ name: 'run', runId: data.active.id });
      return;
    }
    starting.current = true;
    try {
      const run = await game.startLifeMission(pid, missionId, key);
      refresh();
      go({ name: 'run', runId: run.id });
    } catch (e) {
      notify((e as Error).message);
    } finally {
      starting.current = false;
    }
  };
  return (
    <div className="stack">
      <h1><Emoji e="🎯" /> Life goals</h1>
      <p className="muted">Big purchases are maths missions. When you start one, its price is set aside. Wrong steps just get a new try. You never lose money.</p>
      <div className="grid">
        {data.goals.map((g) => {
          const skillsReady = g.skills.every((s) => s.met);
          return (
            <div key={g.mission.id} className="card hued stack" style={hueVar('--c2')} data-testid={`goal-${g.mission.id}`}>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <span className="emoji-badge"><Emoji e={g.mission.emoji} /></span>
                <div>
                  <h3 style={{ margin: 0 }}>{g.mission.name}</h3>
                  <div className="small muted">{g.mission.intro}</div>
                </div>
              </div>
              {g.skills.map((s) => (
                <div key={s.skillId} className="check">
                  <span className={`mark ${s.met ? 'ok' : 'no'}`}>{s.met ? '✔' : '✗'}</span>
                  <span>{s.met ? s.name : `Needs: ${s.name.toLowerCase()}`}</span>
                </div>
              ))}
              {g.tiers.length === 0 ? (
                <button className="btn primary" disabled={!skillsReady || g.done} onClick={() => start(g.mission.id)}>
                  {g.done ? '✔ Done: savings tracker unlocked' : 'Start (free)'}
                </button>
              ) : (
                g.tiers.map((t) => (
                  <div key={t.listing.key} className="row">
                    <span style={{ fontSize: '1.8rem' }}><Emoji e={t.listing.item.emoji} /></span>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div><strong>{t.listing.name}</strong> {t.listing.previousModel && <span className="pill good">last model</span>}</div>
                      <div className="small muted">
                        {formatMoney(t.priceCents)}
                        {t.locked && <> · <Emoji e="🔒" /> locked</>}
                        {t.owned ? ' · owned' : t.shortCents > 0 ? ` · You need ${formatMoney(t.shortCents)} more — about ${t.shifts} shift${t.shifts === 1 ? '' : 's'}` : ''}
                      </div>
                    </div>
                    {t.shortCents > 0 && !t.locked && !t.owned && (
                      <button
                        className="btn"
                        onClick={async () => {
                          await game.setSavingsGoal(pid, t.listing.key);
                          notify('Savings goal set. Price locked!');
                          refresh();
                        }}
                      >
                        <Emoji e="🎯" /> Goal
                      </button>
                    )}
                    <button className="btn primary" disabled={!skillsReady || t.shortCents > 0 || t.owned} onClick={() => start(g.mission.id, t.listing.key)}>
                      Start
                    </button>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
