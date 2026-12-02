import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  type BidAck,
  bidRejectionMessages,
  type BidRejection,
  type LiveResult,
  type LiveSnapshot,
  type LiveTeam,
} from '@hammerxi/shared';
import { and, asc, count, eq, gt, ne, sql } from 'drizzle-orm';
import { AuctionCache } from '../auctions/auction-cache.js';
import type { Actor } from '../auctions/auctions.service.js';
import { movePurse, purseBalances } from '../auctions/ledger.js';
import { AuditService } from '../audit/audit.service.js';
import { AppError, notFound } from '../common/app-error.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { DatabaseService, type Transaction } from '../database/database.service.js';
import { auctions, bids, franchises, players } from '../database/schema.js';
import { LiveHub } from './live-hub.js';
import { LiveStore } from './live-store.js';

// Runs live auctions. Redis holds the moving parts and decides every bid; PostgreSQL records the
// outcome of each lot (sale, ledger settlement) and every accepted bid.
@Injectable()
export class LiveService {
  private readonly logger = new Logger(LiveService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly store: LiveStore,
    private readonly hub: LiveHub,
    private readonly cache: AuctionCache,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async snapshot(orgId: string, auctionId: string): Promise<LiveSnapshot | null> {
    await this.ensureLoaded(orgId, auctionId);
    return this.store.snapshot(auctionId, await this.remainingLots(orgId, auctionId));
  }

  async start(actor: Actor, auctionId: string): Promise<LiveSnapshot> {
    await this.database.withTenant({ userId: actor.userId, orgId: actor.orgId }, async (tx) => {
      const auction = await this.lockAuction(tx, actor.orgId, auctionId);
      if (auction.status !== 'ready') {
        throw new AppError('conflict', 'Mark the auction ready before starting it');
      }
      await tx
        .update(auctions)
        .set({ status: 'live', version: auction.version + 1, updatedAt: new Date() })
        .where(eq(auctions.id, auctionId));
      await this.audit.record(tx, {
        action: 'auction.started',
        actorUserId: actor.userId,
        organizationId: actor.orgId,
        targetType: 'auction',
        targetId: auctionId,
      });
      await this.loadFromDatabase(tx, actor.orgId, auctionId);
    });
    await this.cache.invalidate(actor.orgId, auctionId);
    return this.broadcastSnapshot(actor.orgId, auctionId);
  }

  // Puts the next available player under the hammer, in lot order, wrapping round once the end
  // of the list is reached
  async nextLot(actor: Actor, auctionId: string): Promise<LiveSnapshot> {
    await this.requireRunning(actor.orgId, auctionId);
    const after = await this.store.lastLot(auctionId);
    const player = await this.database.withTenant({ orgId: actor.orgId }, async (tx) => {
      const pick = (from: number) =>
        tx
          .select()
          .from(players)
          .where(
            and(
              eq(players.auctionId, auctionId),
              eq(players.status, 'available'),
              gt(players.lot, from),
            ),
          )
          .orderBy(asc(players.lot))
          .limit(1);
      return (await pick(after))[0] ?? (await pick(0))[0];
    });
    if (!player) throw new AppError('conflict', 'Every player has been through the hammer');

    const seq = await this.store.open(
      auctionId,
      {
        playerId: player.id,
        lot: player.lot,
        name: player.name,
        role: player.role,
        country: player.country,
        overseas: player.overseas,
        capped: player.capped,
        setName: player.setName,
        imageUrl: player.imageUrl,
        basePrice: player.basePrice,
      },
      this.env.LIVE_OPEN_MS,
    );
    if (seq === null) throw new AppError('conflict', 'Close the current lot first');
    return this.broadcastSnapshot(actor.orgId, auctionId);
  }

  // The auctioneer brings the hammer down early: sold to the leader, or unsold if asked
  async closeNow(actor: Actor, auctionId: string, unsold: boolean): Promise<LiveSnapshot> {
    await this.requireRunning(actor.orgId, auctionId);
    const result = await this.store.close(auctionId, { force: true, unsold });
    if (!result) throw new AppError('conflict', 'No player is under the hammer');
    await this.settle(actor.orgId, auctionId, result);
    return this.snapshotOrThrow(actor.orgId, auctionId);
  }

  async pause(actor: Actor, auctionId: string, action: 'pause' | 'resume'): Promise<LiveSnapshot> {
    await this.requireRunning(actor.orgId, auctionId);
    if (!(await this.store.pause(auctionId, action))) {
      throw new AppError(
        'conflict',
        action === 'pause' ? 'Nothing is being bid on' : 'The auction is not paused',
      );
    }
    return this.broadcastSnapshot(actor.orgId, auctionId);
  }

  async end(actor: Actor, auctionId: string): Promise<LiveSnapshot> {
    await this.requireRunning(actor.orgId, auctionId);
    if (!(await this.store.end(auctionId))) {
      throw new AppError('conflict', 'Close the current lot before ending the auction');
    }
    await this.database.withTenant({ userId: actor.userId, orgId: actor.orgId }, async (tx) => {
      const auction = await this.lockAuction(tx, actor.orgId, auctionId);
      await tx
        .update(auctions)
        .set({ status: 'completed', version: auction.version + 1, updatedAt: new Date() })
        .where(eq(auctions.id, auctionId));
      await this.audit.record(tx, {
        action: 'auction.completed',
        actorUserId: actor.userId,
        organizationId: actor.orgId,
        targetType: 'auction',
        targetId: auctionId,
      });
    });
    await this.cache.invalidate(actor.orgId, auctionId);
    return this.broadcastSnapshot(actor.orgId, auctionId);
  }

  async bid(
    userId: string,
    input: { auctionId: string; franchiseId: string; amount: number; requestId: string },
  ): Promise<BidAck> {
    const outcome = await this.store.bid(
      input.auctionId,
      input.franchiseId,
      input.amount,
      input.requestId,
      userId,
      this.env.LIVE_EXTEND_MS,
    );
    if (!outcome.ok) {
      const code = outcome.code as BidRejection;
      return { ok: false, code, message: bidRejectionMessages[code] };
    }
    // Everyone sees the bid first; the permanent record follows off the hot path
    this.hub.emit(input.auctionId, 'live:bid', {
      seq: outcome.seq,
      playerId: outcome.playerId!,
      price: outcome.price,
      leaderId: outcome.leader!,
      deadline: outcome.deadline!,
      now: outcome.now!,
    });
    void this.recordBid(userId, input, outcome).catch((error: unknown) =>
      this.logger.error(`Could not record bid ${outcome.seq}: ${(error as Error).message}`),
    );
    return { ok: true, seq: outcome.seq, price: outcome.price };
  }

  // Called by the hammer for every auction whose clock has run out
  async closeDue(auctionId: string): Promise<void> {
    const result = await this.store.close(auctionId, { force: false });
    if (!result) return;
    const orgId = await this.store.orgOf(auctionId);
    if (orgId) await this.settle(orgId, auctionId, result);
  }

  // --- internals -------------------------------------------------------------------------------

  // Records the lot's outcome. Guarded on the player still being available, so settling the
  // same result twice changes nothing and never charges a purse twice.
  private async settle(orgId: string, auctionId: string, result: LiveResult): Promise<void> {
    try {
      await this.database.withTenant({ orgId }, async (tx) => {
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
        if (player && result.type === 'sold' && result.franchiseId && result.price) {
          await movePurse(tx, {
            organizationId: orgId,
            auctionId,
            franchiseId: result.franchiseId,
            kind: 'settlement',
            amount: -result.price,
          });
        }
      });
      await this.cache.invalidate(orgId, auctionId);
    } catch (error) {
      this.logger.error(`Could not record lot result ${result.seq}: ${(error as Error).message}`);
    }
    const snapshot = await this.store.snapshot(
      auctionId,
      await this.remainingLots(orgId, auctionId),
    );
    this.hub.emit(auctionId, 'live:result', { result, snapshot });
  }

  private async recordBid(
    userId: string,
    input: { auctionId: string; franchiseId: string },
    outcome: { seq: number; price: number; playerId?: string; now?: number },
  ) {
    const orgId = await this.store.orgOf(input.auctionId);
    if (!orgId || !outcome.playerId) return;
    await this.database.withTenant({ orgId }, (tx) =>
      tx
        .insert(bids)
        .values({
          organizationId: orgId,
          auctionId: input.auctionId,
          playerId: outcome.playerId!,
          franchiseId: input.franchiseId,
          amount: outcome.price,
          seq: outcome.seq,
          placedBy: userId,
          placedAt: new Date(outcome.now ?? Date.now()),
        })
        .onConflictDoNothing(),
    );
  }

  private async broadcastSnapshot(orgId: string, auctionId: string): Promise<LiveSnapshot> {
    const snapshot = await this.snapshotOrThrow(orgId, auctionId);
    this.hub.emit(auctionId, 'live:state', snapshot);
    return snapshot;
  }

  private async snapshotOrThrow(orgId: string, auctionId: string): Promise<LiveSnapshot> {
    const snapshot = await this.snapshot(orgId, auctionId);
    if (!snapshot) throw new AppError('conflict', 'This auction is not running');
    return snapshot;
  }

  private async requireRunning(orgId: string, auctionId: string): Promise<void> {
    await this.ensureLoaded(orgId, auctionId);
    if (!(await this.store.exists(auctionId))) {
      throw new AppError('conflict', 'This auction is not running');
    }
  }

  // After a restart or a Redis flush, a running auction is rebuilt from PostgreSQL with no lot
  // open: purses come from the ledger and squads from sold players
  private async ensureLoaded(orgId: string, auctionId: string): Promise<void> {
    if (await this.store.exists(auctionId)) return;
    await this.database.withTenant({ orgId }, async (tx) => {
      const [auction] = await tx
        .select({ status: auctions.status })
        .from(auctions)
        .where(and(eq(auctions.id, auctionId), eq(auctions.organizationId, orgId)));
      if (auction?.status === 'live' || auction?.status === 'paused') {
        await this.loadFromDatabase(tx, orgId, auctionId);
      }
    });
  }

  private async loadFromDatabase(tx: Transaction, orgId: string, auctionId: string) {
    const [auction] = await tx.select().from(auctions).where(eq(auctions.id, auctionId));
    if (!auction) throw notFound('Auction');
    const teams = await tx
      .select({ id: franchises.id })
      .from(franchises)
      .where(eq(franchises.auctionId, auctionId));
    const balances = await purseBalances(
      tx,
      teams.map((team) => team.id),
    );
    const squads = await tx
      .select({
        franchiseId: players.franchiseId,
        squad: count(),
        overseas: sql<number>`count(*) FILTER (WHERE ${players.overseas})::int`,
      })
      .from(players)
      .where(and(eq(players.auctionId, auctionId), eq(players.status, 'sold')))
      .groupBy(players.franchiseId);
    const [last] = await tx
      .select({ lot: sql<number | null>`max(${players.lot})` })
      .from(players)
      .where(and(eq(players.auctionId, auctionId), ne(players.status, 'available')));

    const map: Record<string, LiveTeam> = {};
    for (const team of teams) {
      const squad = squads.find((row) => row.franchiseId === team.id);
      map[team.id] = {
        purse: balances.get(team.id) ?? 0,
        squad: squad?.squad ?? 0,
        overseas: squad?.overseas ?? 0,
      };
    }
    await this.store.load(auctionId, {
      orgId,
      squadMax: auction.squadMax,
      overseasMax: auction.overseasMax,
      increments: auction.increments,
      teams: map,
      lastLot: Number(last?.lot ?? 0),
    });
  }

  private async remainingLots(orgId: string, auctionId: string): Promise<number> {
    const [row] = await this.database.withTenant({ orgId }, (tx) =>
      tx
        .select({ total: count() })
        .from(players)
        .where(and(eq(players.auctionId, auctionId), eq(players.status, 'available'))),
    );
    return row?.total ?? 0;
  }

  private async lockAuction(tx: Transaction, orgId: string, auctionId: string) {
    const [auction] = await tx
      .select()
      .from(auctions)
      .where(and(eq(auctions.id, auctionId), eq(auctions.organizationId, orgId)))
      .for('update');
    if (!auction) throw notFound('Auction');
    return auction;
  }
}
