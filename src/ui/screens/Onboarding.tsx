import { useState } from 'react';
import { game, useApp } from '../store';
import { useAsync } from '../hooks';
import { hueVar } from '../components/Fun';
import { Emoji, Fx } from '../components/Emoji';

const AVATARS = ['🧑🏻', '🧑🏽', '🧑🏿', '👩🏻', '👩🏽', '👩🏿', '👨🏻', '👨🏽', '👨🏿', '🧑🏼‍🦰', '👩🏼‍🦱', '🧑🏾‍🦱'];

export function ProfilesScreen() {
  const { go, setProfile } = useApp();
  const { data: profiles } = useAsync(() => game.listProfiles());
  if (!profiles) return null;
  return (
    <div className="stack" style={{ maxWidth: 560, margin: '40px auto', width: '100%' }}>
      <div className="center">
        <div className="big-emoji float" style={{ fontSize: '5rem' }}><Emoji e="🏙️" /></div>
        <h1 style={{ fontSize: '2.6rem' }}>Maths Careers</h1>
        <p className="muted">Find a job in Toronto. Earn money. Build your life.</p>
      </div>
      {profiles.map((p) => (
        <button
          key={p.id}
          className="btn block big"
          style={{ justifyContent: 'flex-start', fontSize: '1.3rem' }}
          onClick={() => {
            setProfile(p.id);
            go(p.onboarded ? { name: 'home' } : { name: 'onboarding' });
          }}
        >
          <span style={{ fontSize: '1.8rem' }}><Emoji e={p.avatar} /></span> {p.name}
        </button>
      ))}
      <button
        className="btn primary block big"
        onClick={() => {
          setProfile(null);
          go({ name: 'onboarding' });
        }}
        data-testid="new-player"
      >
        <Fx>{profiles.length ? '✨ New player' : '🚀 Start'}</Fx>
      </button>
      <button className="btn ghost small" onClick={() => go({ name: 'parent' })}>Parents</button>
    </div>
  );
}

type Step = 'story' | 'character' | 'interests' | 'guide';

export function Onboarding() {
  const { profileId, setProfile, go, refresh } = useApp();
  const story = game.pack.story;
  const [step, setStep] = useState<Step>(profileId ? 'interests' : 'story');
  const [panel, setPanel] = useState(0);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[1]);
  const [q, setQ] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});

  if (step === 'story') {
    const p = story.panels[panel];
    return (
      <div className="card hued hero stack" style={{ ...hueVar(['--c3', '--c4', '--c2', '--c6', '--c1'][panel % 5]), maxWidth: 560, margin: '40px auto', width: '100%' }}>
        <div key={panel} className="big-emoji float" style={{ fontSize: '5rem' }}><Emoji e={p.emoji} /></div>
        <h1>{p.title}</h1>
        <p>{p.text}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn ghost" onClick={() => setStep('character')}>Skip</button>
          <button className="btn primary big" onClick={() => (panel + 1 < story.panels.length ? setPanel(panel + 1) : setStep('character'))} data-testid="story-next">
            {panel + 1 < story.panels.length ? 'Next' : 'Let’s go'}
          </button>
        </div>
        <p className="small muted">{panel + 1} / {story.panels.length}</p>
      </div>
    );
  }

  if (step === 'character') {
    return (
      <div className="card hued stack" style={{ ...hueVar('--c4'), maxWidth: 560, margin: '24px auto', width: '100%' }}>
        <h1>Create your character</h1>
        <label className="stack">
          <span>Your name</span>
          <input className="text" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Type your name" data-testid="name" />
        </label>
        <div className="row">
          {AVATARS.map((a) => (
            <button key={a} className={`btn ${a === avatar ? 'selected' : ''}`} style={{ fontSize: '2.2rem', padding: 8 }} onClick={() => setAvatar(a)} aria-label="Pick avatar"><Emoji e={a} /></button>
          ))}
        </div>
        <button
          className="btn primary big"
          disabled={!name.trim()}
          onClick={async () => {
            const p = await game.createProfile(name.trim(), avatar);
            setProfile(p.id);
            setStep('interests');
          }}
          data-testid="create"
        >
          Continue
        </button>
      </div>
    );
  }

  if (step === 'interests') {
    const question = story.interestQuestions[q];
    const picked = answers[question.id] ?? [];
    const toggle = (id: string) => {
      const next = question.multi ? (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) : [id];
      setAnswers({ ...answers, [question.id]: next });
    };
    return (
      <div className="card hued stack" style={{ ...hueVar('--c2'), maxWidth: 640, margin: '24px auto', width: '100%' }}>
        <div className="guide-row">
          <span className="big-emoji float"><Emoji e={story.guideEmoji} /></span>
          <div className="speech">
            <strong>{story.guideName}, career guide</strong>
            <p className="small" style={{ margin: 0 }}>{q === 0 ? 'Welcome to the Toronto Career Centre! First, tell me about you.' : 'Great. Next one!'}</p>
          </div>
        </div>
        <h2>{question.question}</h2>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
          {question.options.map((o) => (
            <button key={o.id} className={`btn tile ${picked.includes(o.id) ? 'selected' : ''}`} onClick={() => toggle(o.id)} data-testid={`opt-${o.id}`}>
              <span className="big-emoji"><Emoji e={o.emoji} /></span>
              {o.label}
            </button>
          ))}
        </div>
        <button
          className="btn primary big"
          disabled={picked.length === 0}
          data-testid="interest-next"
          onClick={async () => {
            if (q + 1 < story.interestQuestions.length) setQ(q + 1);
            else {
              await game.saveInterests(profileId!, answers);
              setStep('guide');
            }
          }}
        >
          Next
        </button>
      </div>
    );
  }

  return (
    <div className="card hued hero stack" style={{ ...hueVar('--c2'), maxWidth: 560, margin: '40px auto', width: '100%' }}>
      <div className="big-emoji float" style={{ fontSize: '4.5rem' }}><Emoji e={story.guideEmoji} /></div>
      <h2>Now a few maths questions</h2>
      <p>{story.guideName}: “Employers want to know what you can already do. Answer what you can. It takes about 5 minutes, and there’s no timer.”</p>
      <button
        className="btn primary big"
        data-testid="start-placement"
        onClick={async () => {
          const run = await game.startPlacementSitting(profileId!, 'round1');
          refresh();
          go({ name: 'run', runId: run.id });
        }}
      >
        I’m ready! <Emoji e="🙌" />
      </button>
    </div>
  );
}
