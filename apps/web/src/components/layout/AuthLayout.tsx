import { lazy, type ReactNode, Suspense } from 'react';
import { Link } from 'react-router';
import { Headline, Word } from '../motion/Headline';
import { Ticker } from '../motion/Ticker';
import { Wordmark } from '../ui/Wordmark';

const SportBall = lazy(() => import('../motion/SportBall'));

const tickerItems = [
  'Bid loud',
  'Build your XI',
  'Live player auctions',
  'Every paddle counts',
  'Going once, going twice',
];

// A slow beam swinging over the stands, like a ground's light towers warming up
function Floodlight({ className, tint }: { className: string; tint: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute -top-24 h-[130%] w-[36rem] origin-top animate-[sweep_11s_ease-in-out_infinite_alternate] opacity-70 [clip-path:polygon(46%_0,54%_0,100%_100%,0_100%)] max-lg:hidden ${className}`}
      style={{
        background: `linear-gradient(to bottom, rgb(${tint} / 0.16), rgb(${tint} / 0.04) 55%, transparent 80%)`,
      }}
    />
  );
}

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
    <div className="relative min-h-dvh overflow-hidden bg-void">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-40 size-[38rem] rounded-full bg-lime/10 blur-[140px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 bottom-0 size-[34rem] rounded-full bg-pink/12 blur-[140px]"
      />
      <Floodlight className="-left-[18rem] [--from:-14deg] [--to:10deg]" tint="212 255 58" />
      <Floodlight
        className="-right-[18rem] [--from:12deg] [--to:-9deg] [animation-delay:-4s]"
        tint="255 62 165"
      />

      <div className="relative mx-auto grid min-h-dvh max-w-7xl lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="relative flex flex-col px-5 pt-6 sm:px-10 lg:pb-24">
          <Link to="/" className="w-fit text-h3" aria-label="HammerXI home">
            <Wordmark />
          </Link>

          <div className="relative mt-6 flex flex-1 flex-col justify-center lg:mt-0">
            <div className="pointer-events-none absolute -top-6 right-0 aspect-square w-[min(34vw,22rem)] translate-x-[18%] max-lg:hidden">
              <Suspense fallback={null}>
                <SportBall />
              </Suspense>
            </div>
            <div className="pointer-events-none mx-auto aspect-square w-40 lg:hidden">
              <Suspense fallback={null}>
                <SportBall />
              </Suspense>
            </div>
            <Headline className="relative z-10 mt-40 text-[clamp(2.75rem,7vw,6rem)] leading-[0.9] max-lg:hidden">
              <Word>Bid</Word> <Word className="text-lime">loud.</Word>
              <br />
              <Word>Build</Word> <Word>your</Word> <Word className="text-pink">XI.</Word>
            </Headline>
            <p className="relative z-10 mt-6 max-w-md text-lead text-mist max-lg:hidden">
              Run live player auctions with your league, in cricket, football, kabaddi, basketball
              or any sport. Real paddles, real purses, real drama.
            </p>
          </div>
        </section>

        <main className="relative flex flex-col justify-center px-5 pt-4 pb-28 sm:px-10 lg:py-16">
          <div className="glass w-full max-w-md animate-[rise_500ms_var(--ease-spring)] rounded-sheet p-6 max-lg:mx-auto sm:p-9 lg:ml-auto">
            <h1 className="shout text-h2">{title}</h1>
            {intro && <div className="mt-3 text-body text-mist">{intro}</div>}
            <div className="mt-8">{children}</div>
          </div>
        </main>
      </div>

      <Ticker items={tickerItems} className="absolute inset-x-[-2%] bottom-6 -rotate-2" />
    </div>
  );
}
