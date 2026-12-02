import { z } from 'zod';
import type { BowlingStyle, PlayerRole, PlayerStats } from './auctions.js';

// A lot opens with this long on the clock; any bid leaves at least EXTEND_MS to answer it
export const liveTiming = { openMs: 15_000, extendMs: 10_000 } as const;

export const LIVE_SOCKET_PATH = '/api/live';

export type LivePhase = 'idle' | 'bidding' | 'paused' | 'ended';

export interface LiveLot {
  playerId: string;
  lot: number;
  name: string;
  role: PlayerRole;
  country: string;
  overseas: boolean;
  capped: boolean;
  setName: string | null;
  imageUrl: string | null;
  rating: number | null;
  style: BowlingStyle | null;
  stats: PlayerStats | null;
  basePrice: number;
  price: number;
  leaderId: string | null;
  // Server clock, in milliseconds; null while paused
  deadline: number | null;
  remainingMs: number | null;
}

export interface LiveTeam {
  purse: number;
  squad: number;
  overseas: number;
}

export interface LiveResult {
  type: 'sold' | 'unsold';
  playerId: string;
  name: string;
  imageUrl?: string | null;
  franchiseId: string | null;
  price: number | null;
  seq: number;
  overseas?: boolean;
  lot?: number;
}

export interface LiveSnapshot {
  auctionId: string;
  phase: LivePhase;
  seq: number;
  now: number;
  lot: LiveLot | null;
  teams: Record<string, LiveTeam>;
  lastResult: LiveResult | null;
  remainingLots: number;
  // True after the room was rebuilt from the event log; the auctioneer confirms before play resumes
  recovered: boolean;
}

export const liveEventTypes = [
  'open',
  'bid',
  'sold',
  'unsold',
  'pause',
  'resume',
  'end',
  'undo',
] as const;
export type LiveEventType = (typeof liveEventTypes)[number];

export interface LiveEventRecord {
  seq: number;
  type: LiveEventType;
  payload: Record<string, unknown>;
  at: string;
}

export interface ReconcileReport {
  ok: boolean;
  redisSeq: number;
  loggedSeq: number;
  deadLetters: number;
  differences: string[];
}

// Sent to everyone in the room after an accepted bid; the only delta, since bids are the hot path
export interface LiveBidEvent {
  seq: number;
  playerId: string;
  price: number;
  leaderId: string;
  deadline: number;
  now: number;
}

export const bidRejections = [
  'not_open',
  'closed',
  'already_leading',
  'stale_amount',
  'no_team',
  'insufficient_purse',
  'squad_full',
  'overseas_full',
  'not_allowed',
  'rate_limited',
] as const;
export type BidRejection = (typeof bidRejections)[number];

export const bidRejectionMessages: Record<BidRejection, string> = {
  not_open: 'No player is under the hammer',
  closed: 'Too late, the hammer fell',
  already_leading: 'You already hold the highest bid',
  stale_amount: 'Someone bid first. Try the new price.',
  no_team: 'That team is not in this auction',
  insufficient_purse: 'Not enough purse left for this bid',
  squad_full: 'This squad is full',
  overseas_full: 'This squad has its maximum overseas players',
  not_allowed: 'You cannot bid for that team',
  rate_limited: 'Slow down a little',
};

export type BidAck =
  { ok: true; seq: number; price: number } | { ok: false; code: BidRejection; message: string };

export const bidRequestSchema = z.object({
  auctionId: z.uuid(),
  franchiseId: z.uuid(),
  amount: z.number().int().positive(),
  requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
});

export const joinRequestSchema = z.object({ orgId: z.uuid(), auctionId: z.uuid() });

export interface JoinAck {
  ok: boolean;
  message?: string;
  snapshot?: LiveSnapshot;
  canRun?: boolean;
  // Teams this person may bid for: their own, or every team for those running the room
  biddableTeamIds?: string[];
}
