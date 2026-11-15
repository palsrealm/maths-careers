import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from './store';

/** Load async data; reloads when deps or the global refresh counter change. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; reload: () => void; error: unknown } {
  const version = useApp((s) => s.version);
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then(
      (d) => live && setData(d),
      (e) => live && setError(e),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, tick]);
  return { data, error, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Read-aloud with the Web Speech API (en-CA voice when available). */
export function useSpeech() {
  const [speaking, setSpeaking] = useState(false);
  const endedAt = useRef<number | null>(null);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const speak = useCallback(
    (text: string) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/−/g, ' minus ').replace(/×/g, ' times ').replace(/÷/g, ' divided by '));
      const voices = window.speechSynthesis.getVoices();
      const v = voices.find((x) => x.lang === 'en-CA') ?? voices.find((x) => x.lang.startsWith('en'));
      if (v) u.voice = v;
      u.lang = v?.lang ?? 'en-CA';
      u.rate = 0.95;
      u.onstart = () => setSpeaking(true);
      u.onend = () => {
        setSpeaking(false);
        endedAt.current = performance.now();
      };
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    },
    [supported],
  );
  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);
  return { speak, speaking, supported, endedAt };
}
