import type { Run } from '@/models/game.models';

export type RunEvent = 'trap' | 'death' | 'win';

/** What happened between two frames, for sound and other feedback. */
export function getRunEvents(prev: Run, next: Run): RunEvent[] {
  const events: RunEvent[] = [];
  const triggered = next.fired.length > prev.fired.length;
  const countStarts = (run: Run) => run.pending.filter((p) => !p.step).length;
  const delayedFired = countStarts(next) < countStarts(prev);
  if (triggered || delayedFired) events.push('trap');
  if (next.status !== prev.status) {
    if (next.status === 'dead') events.push('death');
    if (next.status === 'won') events.push('win');
  }
  return events;
}
