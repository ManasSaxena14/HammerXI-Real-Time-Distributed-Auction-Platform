import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Executor } from '../database/database.service.js';
import { purseLedger } from '../database/schema.js';

type Kind = (typeof purseLedger.$inferInsert)['kind'];

export interface PurseMove {
  organizationId: string;
  auctionId: string;
  franchiseId: string;
  kind: Kind;
  // Positive credits the franchise's purse from the treasury; negative returns money to it
  amount: number;
}

// Writes both legs of one transaction. The database rejects the commit if they do not net to zero.
export async function movePurse(executor: Executor, move: PurseMove): Promise<void> {
  if (move.amount === 0) return;
  const txnId = randomUUID();
  const leg = { txnId, ...move };
  await executor.insert(purseLedger).values([
    { ...leg, account: 'purse', amount: move.amount },
    { ...leg, account: 'treasury', amount: -move.amount },
  ]);
}

export async function purseBalances(
  executor: Executor,
  franchiseIds: string[],
): Promise<Map<string, number>> {
  if (franchiseIds.length === 0) return new Map();
  const rows = await executor
    .select({
      franchiseId: purseLedger.franchiseId,
      balance: sql<string>`sum(${purseLedger.amount})`,
    })
    .from(purseLedger)
    .where(and(inArray(purseLedger.franchiseId, franchiseIds), eq(purseLedger.account, 'purse')))
    .groupBy(purseLedger.franchiseId);
  return new Map(rows.map((row) => [row.franchiseId, Number(row.balance)]));
}
