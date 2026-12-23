import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui.tsx';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import { useMatchView } from '../../hooks/useMatch.ts';
import { useGameOn, useLegSong, useWinSong } from '../../hooks/useSound.ts';
import { setMuted, stopWinSong, unlockAudio } from '../../services/audio/sound.ts';
import { DartSounds } from '../stage/DartSounds.tsx';
import { ScoreCaller } from '../stage/ScoreCaller.tsx';

const KEY = 'darts.scorer.sound';

/** For playing without the stage: this tablet / laptop plays the win song and the score caller. Off by default. */
export function DeviceSound() {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === '1');
  const toggle = () => {
    localStorage.setItem(KEY, on ? '0' : '1');
    if (on) stopWinSong();
    else {
      setMuted(false);
      void unlockAudio();
    }
    setOn(!on);
  };
  return (
    <>
      <Button size="sm" icon={on ? Volume2 : VolumeX} onClick={toggle} aria-pressed={on} aria-label="Sound on this device" title="Win song and score caller on this device (for playing without the stage)">
        <span className="hidden xl:inline">{on ? 'Sound on' : 'Sound off'}</span>
      </Button>
      {on && <Speakers />}
    </>
  );
}

function Speakers() {
  // Safari: sound stays on in storage across reloads / returning to the tab, but audio only resumes after a tap (iPhones accept click, not pointerdown).
  useEffect(() => {
    const unlock = () => void unlockAudio();
    unlock();
    document.addEventListener('click', unlock);
    document.addEventListener('visibilitychange', unlock);
    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('visibilitychange', unlock);
    };
  }, []);
  const state = useTournamentState()!;
  const view = useMatchView(state);
  useWinSong(state);
  useLegSong(state, view);
  useGameOn(state);
  return (
    <>
      <ScoreCaller state={state} view={view} />
      <DartSounds state={state} view={view} />
    </>
  );
}
