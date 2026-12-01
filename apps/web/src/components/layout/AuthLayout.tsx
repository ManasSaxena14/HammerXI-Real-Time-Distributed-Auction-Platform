import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Crease } from '../ui/Crease';
import { Wordmark } from '../ui/Wordmark';

const catalogue: [string, string][] = [
  ['Format', 'Live player auction'],
  ['Room', 'Server-timed lots'],
  ['Paddles', 'One per franchise'],
  ['Purse', 'Checked on every bid'],
];

export function AuthLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-rule bg-turf p-12 lg:flex">
        <Link to="/" className="w-fit text-h2" aria-label="HammerXI home">
          <Wordmark />
        </Link>
        <div>
          <p className="eyebrow">Sale catalogue</p>
          <p className="mt-4 max-w-md font-display text-display font-medium tracking-[-0.02em] text-chalk">
            Run the room. Every lot, every paddle, live.
          </p>
          <Crease className="mt-10 max-w-md" />
          <dl className="mt-6 grid max-w-md grid-cols-[auto_1fr] gap-x-8 gap-y-3 font-mono text-small">
            {catalogue.map(([term, detail]) => (
              <div key={term} className="contents">
                <dt className="text-dusk uppercase">{term}</dt>
                <dd className="text-seam">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="font-mono text-caption text-fog">Real-time cricket player auctions</p>
      </aside>

      <main className="flex flex-col px-4 py-8 sm:px-8 lg:justify-center lg:px-16">
        <Link to="/" className="mb-12 w-fit text-h3 lg:hidden" aria-label="HammerXI home">
          <Wordmark />
        </Link>
        <div className="w-full max-w-sm">
          <h1 className="font-display text-h1 font-semibold tracking-[-0.015em]">{title}</h1>
          {intro && <div className="mt-2 text-body text-seam">{intro}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
