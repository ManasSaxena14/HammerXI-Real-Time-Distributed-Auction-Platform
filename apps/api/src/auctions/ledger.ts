import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Executor } from '../database/database.service.js';
import { purseLedger } from '../database/schema.js';

type Kind = (typeof purseLedger.$inferInsert)['kind'];
type Account = (typeof purseLedger.$inferInsert)['account'];

interface Scope {
  organizationId: string;
  auctionId: string;
  franchiseId: string;
}

export interface PurseMove extends Scope {
  kind: Kind;
  // Positive credits the franchise's purse from the treasury; negative returns money to it
  amount: number;
}

// One ledger transaction: legs that must sum to zero. The database rejects the commit otherwise.
async function post(
  executor: Executor,
  scope: Scope,
  kind: Kind,
  legs: { account: Account; amount: number }[],
): Promise<void> {
  const txnId = randomUUID();
  await executor
    .insert(purseLedger)
    .values(
      legs.filter((leg) => leg.amount !== 0).map((leg) => ({ txnId, ...scope, kind, ...leg })),
    );
}

export async function movePurse(executor: Executor, move: PurseMove): Promise<void> {
  if (move.amount === 0) return;
  const { kind, amount, ...scope } = move;
  await post(executor, scope, kind, [
    { account: 'purse', amount },
    { account: 'treasury', amount: -amount },
  ]);
}

// Reserves money for an open bid: it leaves the spendable purse but is not yet spent
export async function holdPurse(executor: Executor, scope: Scope, amount: number): Promise<void> {
  await post(executor, scope, 'hold', [
    { account: 'purse', amount: -amount },
    { account: 'held', amount },
  ]);
}

// Gives a hold back, for example when the bidder is outbid
export async function releasePurse(
  executor: Executor,
  scope: Scope,
  amount: number,
): Promise<void> {
  await post(executor, scope, 'release', [
    { account: 'held', amount: -amount },
    { account: 'purse', amount },
  ]);
}

// Turns a hold into a sale: the money leaves the franchise for good
export async function settleHeld(executor: Executor, scope: Scope, amount: number): Promise<void> {
  await post(executor, scope, 'settlement', [
    { account: 'held', amount: -amount },
    { account: 'treasury', amount },
  ]);
}

async function balancesOf(
  executor: Executor,
  franchiseIds: string[],
  account: Account,
): Promise<Map<string, number>> {
  if (franchiseIds.length === 0) return new Map();
  const rows = await executor
    .select({
      franchiseId: purseLedger.franchiseId,
      balance: sql<string>`sum(${purseLedger.amount})`,
    })
    .from(purseLedger)
    .where(and(inArray(purseLedger.franchiseId, franchiseIds), eq(purseLedger.account, account)))
    .groupBy(purseLedger.franchiseId);
  return new Map(rows.map((row) => [row.franchiseId, Number(row.balance)]));
}

// Spendable purse per franchise
export const purseBalances = (executor: Executor, franchiseIds: string[]) =>
  balancesOf(executor, franchiseIds, 'purse');

// Money reserved for open bids per franchise
export const heldBalances = (executor: Executor, franchiseIds: string[]) =>
  balancesOf(executor, franchiseIds, 'held');
