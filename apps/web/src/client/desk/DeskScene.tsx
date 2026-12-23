import type { QuoteDto } from '../../shared/api-contract';
import { formatCountdown, useCountdown } from '../publication/countdown';
import type { Motion } from '../publication/reveal';
import { DeferredDesk } from './DeferredDesk';

interface DeskSceneProps {
  readonly ready: boolean;
  readonly motion: Motion;
  readonly quote: QuoteDto | undefined;
  readonly onElapsed: () => void;
}

/** Owns the countdown, so each second redraws the desk's clock and not the quote above it. */
export function DeskScene({ onElapsed, ...desk }: DeskSceneProps) {
  const remaining = useCountdown(onElapsed);
  return (
    <aside className="scene scene-lamp" aria-label="Desk lamp, the next quote, and sharing">
      <DeferredDesk {...desk} remainingMs={remaining} />
      <p className="visually-hidden" role="timer">
        {formatCountdown(remaining)} until the next quote
      </p>
    </aside>
  );
}
