import { useState } from 'react';
import Home from '../ui/Home';
import { loadSettings } from '../ui/settings';
import '../ui/story.css';
import MaktabScreen from './MaktabScreen';

/** On a phone the game fills the screen, lying on its side. Browsers that can't do it just go on. */
async function goWide() {
  if (!window.matchMedia('(pointer: coarse)').matches) return;
  try {
    await document.documentElement.requestFullscreen?.();
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch {
    /* not allowed here */
  }
}

/** The story game with its own look: home page, settings, chapter 1 in the real school. */
export default function MaktabStory({ onLeave }: { onLeave: () => void }) {
  const [run, setRun] = useState<{ fresh: boolean } | null>(() => (window.location.hash.includes('debug') ? { fresh: true } : null));
  const [settings, setSettings] = useState(loadSettings);
  if (run)
    return (
      <MaktabScreen
        fresh={run.fresh}
        settings={settings}
        onSettings={setSettings}
        onExit={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
          setRun(null);
        }}
      />
    );
  return (
    <Home
      settings={settings}
      onSettings={setSettings}
      onLeave={onLeave}
      onStart={(fresh) => {
        void goWide();
        setRun({ fresh });
      }}
    />
  );
}
