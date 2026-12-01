import { useState } from 'react';
import { auth, authErrorMessage } from '../../lib/neon';
import { Spinner } from '../../components/ui/Spinner';

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="size-[18px]">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.87 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

// Neon Auth sends the browser to Google and back to the address given here
export function GoogleButton({ next = '/' }: { next?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setPending(true);
    setError(null);
    const { error: failure } = await auth.signIn.social({
      provider: 'google',
      callbackURL: `${window.location.origin}${next}`,
      errorCallbackURL: `${window.location.origin}/sign-in?error=google`,
    });
    if (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void start()}
        disabled={pending}
        className="flex h-13 w-full items-center justify-center gap-3 rounded-control bg-chalk text-body font-bold text-void transition-transform duration-150 ease-snap hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? <Spinner /> : <GoogleMark />} Continue with Google
      </button>
      {error && <p className="mt-2 text-small text-flare">{error}</p>}
      <div className="my-6 flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-rail" />
        <span className="tag text-haze">or</span>
        <span className="h-px flex-1 bg-rail" />
      </div>
    </>
  );
}
