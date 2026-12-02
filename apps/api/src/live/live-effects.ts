import { and, eq } from 'drizzle-orm';
import { movePurse } from '../auctions/ledger.js';
import type { Transaction } from '../database/database.service.js';
import { players } from '../database/schema.js';

export interface ResultEffect {
  type: 'sold' | 'unsold';
  playerId: string;
  franchiseId: string | null;
  price: number | null;
}

// What a sale or an unsold call does to PostgreSQL. Both the request that closed the lot and the
// persistence worker call this; the status guard makes the second call a no-op, so a purse is
// never charged twice however many times an event is replayed.
export async function applyResult(
  tx: Transaction,
  orgId: string,
  auctionId: string,
  result: ResultEffect,
): Promise<boolean> {
  const [player] = await tx
    .update(players)
    .set(
      result.type === 'sold'
        ? {
            status: 'sold',
            franchiseId: result.franchiseId,
            soldPrice: result.price,
            updatedAt: new Date(),
          }
        : { status: 'unsold', updatedAt: new Date() },
    )
    .where(and(eq(players.id, result.playerId), eq(players.status, 'available')))
    .returning({ id: players.id });
  if (!player) return false;
  if (result.type === 'sold' && result.franchiseId && result.price) {
    await movePurse(tx, {
      organizationId: orgId,
      auctionId,
      franchiseId: result.franchiseId,
      kind: 'settlement',
      amount: -result.price,
    });
  }
  return true;
}

// Takes a result back: the player is available again and a sale's money returns to the purse
export async function revertResult(
  tx: Transaction,
  orgId: string,
  auctionId: string,
  result: ResultEffect,
): Promise<boolean> {
  const [player] = await tx
    .update(players)
    .set({ status: 'available', franchiseId: null, soldPrice: null, updatedAt: new Date() })
    .where(and(eq(players.id, result.playerId), eq(players.status, result.type)))
    .returning({ id: players.id });
  if (!player) return false;
  if (result.type === 'sold' && result.franchiseId && result.price) {
    await movePurse(tx, {
      organizationId: orgId,
      auctionId,
      franchiseId: result.franchiseId,
      kind: 'adjustment',
      amount: result.price,
    });
  }
  return true;
}
