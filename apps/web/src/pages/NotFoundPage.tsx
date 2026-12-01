import { Link } from 'react-router';
import { Wordmark } from '../components/ui/Wordmark';
import { useTitle } from '../lib/useTitle';

export function NotFoundPage() {
  useTitle('Not found');
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4">
      <Link to="/" className="w-fit text-h3" aria-label="HammerXI home">
        <Wordmark />
      </Link>
      <p className="eyebrow mt-16">Lot unsold · 404</p>
      <h1 className="mt-3 font-display text-display font-semibold tracking-[-0.02em]">
        Nothing under the hammer here.
      </h1>
      <p className="mt-4 text-lead text-seam">The page you followed does not exist or has moved.</p>
      <Link to="/" className="mt-8 w-fit text-brass underline-offset-4 hover:underline">
        Back to HammerXI
      </Link>
    </main>
  );
}
