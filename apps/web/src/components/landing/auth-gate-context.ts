import { createContext, use } from 'react';

export interface Gate {
  // Asks who the visitor is, then carries on to `next`
  open: (next: string, reason?: string) => void;
  // Signs straight in as a guest and carries on
  guest: (next: string) => Promise<void>;
  guestPending: boolean;
}

export const GateContext = createContext<Gate | null>(null);

export const useAuthGate = () => {
  const gate = use(GateContext);
  if (!gate) throw new Error('useAuthGate needs an AuthGateProvider');
  return gate;
};
