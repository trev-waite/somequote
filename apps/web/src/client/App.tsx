import type { fetchTodayPublication } from './data/api';
import { usePrefersReducedMotion, useTodayPublication } from './data/today';
import { DeskScene } from './desk/DeskScene';
import { Logo } from './Logo';
import { PublicationView } from './publication/Publication';

export function App({ load }: { load?: typeof fetchTodayPublication }) {
  const { state, retry, rollOver } = useTodayPublication(load);
  const motion = usePrefersReducedMotion() ? 'reduced' : 'full';

  return (
    <>
      <div className="scene scene-quote">
        <div className="scene-content">
          <header className="page-header">
            <h1 className="brand">
              <Logo />
            </h1>
          </header>
          <main className="page-main" aria-busy={state.kind === 'loading'}>
            {state.kind === 'ready' && (
              <PublicationView
                key={state.publication.date}
                publication={state.publication}
                motion={motion}
              />
            )}
            {state.kind === 'failed' && (
              <div className="status" role="alert">
                <p>Today’s quote couldn’t be loaded.</p>
                <button type="button" onClick={retry}>
                  Try again
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
      <DeskScene
        ready={state.kind !== 'loading'}
        motion={motion}
        quote={state.kind === 'ready' ? state.publication.quote : undefined}
        onElapsed={rollOver}
      />
    </>
  );
}
