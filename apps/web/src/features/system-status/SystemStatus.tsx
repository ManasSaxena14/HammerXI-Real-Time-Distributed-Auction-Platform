import { dependencyNames, type DependencyName } from '@hammerxi/shared';
import { useReadiness, type ReadinessState } from './useReadiness';

const labels: Record<DependencyName, string> = { postgres: 'PostgreSQL', redis: 'Redis' };

function summarize(state: ReadinessState): string {
  if (state.kind === 'loading') return 'Checking services';
  if (state.kind === 'unreachable') return 'The server cannot be reached';
  return state.report.status === 'ok' ? 'All services operational' : 'Some services are down';
}

export function SystemStatus() {
  const state = useReadiness();

  return (
    <section
      aria-labelledby="system-status"
      className="rounded-xl border border-pitch-700 bg-pitch-900 p-6"
    >
      <h2 id="system-status" className="text-sm font-semibold uppercase tracking-widest text-muted">
        System status
      </h2>
      <p role="status" className="mt-2 text-xl font-semibold">
        {summarize(state)}
      </p>

      {state.kind === 'loaded' && (
        <>
          <ul className="mt-5 divide-y divide-pitch-700">
            {dependencyNames.map((name) => {
              const { status, latencyMs } = state.report.dependencies[name];
              return (
                <li key={name} className="flex items-center justify-between py-3">
                  <span>{labels[name]}</span>
                  <span className={status === 'up' ? 'text-up' : 'text-down'}>
                    {status === 'up' ? `Up · ${latencyMs} ms` : 'Down'}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm text-muted">
            Last checked at {new Date(state.report.checkedAt).toLocaleTimeString()}
          </p>
        </>
      )}
    </section>
  );
}
