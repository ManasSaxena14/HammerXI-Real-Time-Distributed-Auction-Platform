import { SystemStatus } from './features/system-status/SystemStatus';

export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-8 px-4 py-12">
      <header>
        <h1 className="text-4xl font-bold tracking-tight">
          Hammer<span className="text-gold">XI</span>
        </h1>
        <p className="mt-2 text-muted">Real-time cricket player auctions.</p>
      </header>
      <SystemStatus />
    </main>
  );
}
