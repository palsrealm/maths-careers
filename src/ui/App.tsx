import { useEffect, useState } from 'react';
import { formatMoney } from '../engine/answers';
import { game, useApp } from './store';
import { useAsync } from './hooks';
import { Onboarding, ProfilesScreen } from './screens/Onboarding';
import { Home } from './screens/Home';
import { Jobs } from './screens/Jobs';
import { RunScreen } from './screens/RunScreen';
import { Goals, Shop } from './screens/Shop';
import { Parent } from './screens/Parent';
import { Emoji, Fx } from './components/Emoji';

export function App() {
  const { screen, go, profileId, toast } = useApp();
  const [ready, setReady] = useState(false);
  const { data: onboarded } = useAsync(async () => (profileId ? !!(await game.db.profiles.get(profileId))?.onboarded : false), [profileId, screen]);

  useEffect(() => {
    (async () => {
      try {
        await navigator.storage?.persist?.();
      } catch {
        /* not supported */
      }
      if (profileId) {
        const p = await game.db.profiles.get(profileId);
        if (p?.onboarded) {
          const active = await game.activeRun(p.id);
          go(active && active.kind !== 'placement' ? { name: 'run', runId: active.id } : { name: 'home' });
        } else if (p) {
          const active = await game.activePlacementRun(p.id);
          go(active ? { name: 'run', runId: active.id } : { name: 'onboarding' });
        } else go({ name: 'profiles' });
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) return null;
  const inGame = profileId && onboarded && !['profiles', 'onboarding', 'parent'].includes(screen.name);
  return (
    <div className="app">
      {inGame && <TopBar />}
      {screen.name === 'profiles' && <ProfilesScreen />}
      {screen.name === 'onboarding' && <Onboarding />}
      {screen.name === 'home' && <Home />}
      {screen.name === 'jobs' && <Jobs />}
      {screen.name === 'run' && <RunScreen key={screen.runId} runId={screen.runId} />}
      {screen.name === 'shop' && <Shop />}
      {screen.name === 'goals' && <Goals />}
      {screen.name === 'parent' && <Parent />}
      {toast && <div className="toast" role="status"><Fx>{toast}</Fx></div>}
    </div>
  );
}

function TopBar() {
  const { profileId, go, screen } = useApp();
  const { data } = useAsync(async () => ({ balance: await game.balance(profileId!), profile: await game.profile(profileId!) }), [profileId, screen]);
  return (
    <div className="topbar">
      <button className="btn" onClick={() => go({ name: 'home' })} aria-label="Home" data-testid="home"><Emoji e="🏠" /></button>
      <div className="title"><span className="logo"><Emoji e="🏙️" /></span> <span className="grad">Maths Careers</span></div>
      <span className="wallet" data-testid="wallet">{data ? formatMoney(data.balance) : '…'}</span>
      <button className="btn ghost" onClick={() => go({ name: 'profiles' })} aria-label="Switch player"><Emoji e={data?.profile.avatar ?? '🙂'} /></button>
      <button className="btn ghost small" onClick={() => go({ name: 'parent' })} aria-label="Parents"><Emoji e="⚙️" /></button>
    </div>
  );
}
