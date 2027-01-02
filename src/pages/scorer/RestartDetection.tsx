import { RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { restartDetection } from '../../services/autodarts.ts';

/** One press for "Stop detection", a moment, and "Start detection". */
export function RestartDetection() {
  const { busy, error, run } = useAsyncAction();
  return <>
    <Button size="sm" icon={RefreshCw} disabled={busy} title="Take the darts out first. Stops AutoDarts and starts it again." onClick={() => void run(restartDetection)}>{busy ? 'Restarting…' : 'Restart board'}</Button>
    {error && <span role="alert" className="text-accent-warning">Could not restart AutoDarts. Is Desktop running?</span>}
  </>;
}
