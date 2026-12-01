import { Injectable } from '@nestjs/common';
import type {
  IncrementBand,
  LiveLot,
  LivePhase,
  LiveResult,
  LiveSnapshot,
  LiveTeam,
} from '@hammerxi/shared';
import type { Redis } from 'ioredis';
import { RedisService } from '../redis/redis.service.js';
import { BID, CLOSE, END, OPEN, PAUSE } from './scripts.js';

const DEADLINES = 'live:deadlines';
const keys = (auctionId: string) => {
  const base = `live:{${auctionId}}`;
  return { live: base, teams: `${base}:teams`, events: `${base}:events`, base };
};

type LotDetails = Omit<LiveLot, 'price' | 'leaderId' | 'deadline' | 'remainingMs'>;

export interface BidOutcome {
  ok: boolean;
  code?: string;
  seq: number;
  price: number;
  leader?: string;
  deadline?: number;
  now?: number;
  playerId?: string;
}

interface Scripts {
  liveBid(...args: (string | number)[]): Promise<string>;
  liveOpen(...args: (string | number)[]): Promise<string>;
  liveClose(...args: (string | number)[]): Promise<string | null>;
  livePause(...args: (string | number)[]): Promise<number | null>;
  liveEnd(...args: (string | number)[]): Promise<number | null>;
}

export interface LoadInput {
  orgId: string;
  squadMax: number;
  overseasMax: number;
  increments: IncrementBand[];
  teams: Record<string, LiveTeam>;
  lastLot: number;
}

// The live state of every running auction, held in Redis and changed only through the scripts
@Injectable()
export class LiveStore {
  private readonly redis: Redis & Scripts;

  constructor(redisService: RedisService) {
    const client = redisService.client;
    client.defineCommand('liveBid', { numberOfKeys: 5, lua: BID });
    client.defineCommand('liveOpen', { numberOfKeys: 3, lua: OPEN });
    client.defineCommand('liveClose', { numberOfKeys: 4, lua: CLOSE });
    client.defineCommand('livePause', { numberOfKeys: 3, lua: PAUSE });
    client.defineCommand('liveEnd', { numberOfKeys: 3, lua: END });
    this.redis = client as Redis & Scripts;
  }

  async exists(auctionId: string): Promise<boolean> {
    return (await this.redis.exists(keys(auctionId).live)) === 1;
  }

  async orgOf(auctionId: string): Promise<string | null> {
    return this.redis.hget(keys(auctionId).live, 'orgId');
  }

  async load(auctionId: string, input: LoadInput): Promise<void> {
    const k = keys(auctionId);
    const teamFields: Record<string, number> = {};
    for (const [id, team] of Object.entries(input.teams)) {
      teamFields[`p:${id}`] = team.purse;
      teamFields[`s:${id}`] = team.squad;
      teamFields[`o:${id}`] = team.overseas;
    }
    const transaction = this.redis
      .multi()
      .del(k.live, k.teams)
      .hset(k.live, {
        phase: 'idle',
        seq: 0,
        orgId: input.orgId,
        squadMax: input.squadMax,
        overseasMax: input.overseasMax,
        increments: JSON.stringify(input.increments),
        lastLot: input.lastLot,
        lot: '',
        playerId: '',
        leader: '',
        lastResult: '',
      });
    if (Object.keys(teamFields).length > 0) transaction.hset(k.teams, teamFields);
    await transaction.exec();
  }

  async snapshot(auctionId: string, remainingLots: number): Promise<LiveSnapshot | null> {
    const k = keys(auctionId);
    const [[, live], [, teams], [, time]] = (await this.redis
      .multi()
      .hgetall(k.live)
      .hgetall(k.teams)
      .time()
      .exec()) as [
      [null, Record<string, string>],
      [null, Record<string, string>],
      [null, string[]],
    ];
    if (!live.phase) return null;

    const teamMap: Record<string, LiveTeam> = {};
    for (const [field, value] of Object.entries(teams)) {
      const [kind, id] = [field.slice(0, 1), field.slice(2)];
      const team = (teamMap[id] ??= { purse: 0, squad: 0, overseas: 0 });
      if (kind === 'p') team.purse = Number(value);
      if (kind === 's') team.squad = Number(value);
      if (kind === 'o') team.overseas = Number(value);
    }

    const details = live.lot ? (JSON.parse(live.lot) as LotDetails) : null;
    const lot: LiveLot | null = details
      ? {
          ...details,
          price: Number(live.price),
          leaderId: live.leader || null,
          deadline: live.deadline ? Number(live.deadline) : null,
          remainingMs: live.remaining ? Number(live.remaining) : null,
        }
      : null;

    return {
      auctionId,
      phase: live.phase as LivePhase,
      seq: Number(live.seq),
      now: Number(time[0]) * 1000 + Math.floor(Number(time[1]) / 1000),
      lot,
      teams: teamMap,
      lastResult: live.lastResult ? (JSON.parse(live.lastResult) as LiveResult) : null,
      remainingLots,
    };
  }

  // Redis time, which every deadline is measured in
  async now(): Promise<number> {
    const [seconds, micros] = await this.redis.time();
    return Number(seconds) * 1000 + Math.floor(Number(micros) / 1000);
  }

  async lastLot(auctionId: string): Promise<number> {
    return Number((await this.redis.hget(keys(auctionId).live, 'lastLot')) ?? 0);
  }

  async bid(
    auctionId: string,
    franchiseId: string,
    amount: number,
    requestId: string,
    placedBy: string,
    extendMs: number,
  ): Promise<BidOutcome> {
    const k = keys(auctionId);
    const reply = await this.redis.liveBid(
      k.live,
      k.teams,
      `${k.base}:req:${requestId}`,
      k.events,
      DEADLINES,
      franchiseId,
      amount,
      auctionId,
      extendMs,
      placedBy,
    );
    return JSON.parse(reply) as BidOutcome;
  }

  async open(auctionId: string, lot: LotDetails, openMs: number): Promise<number | null> {
    const k = keys(auctionId);
    const reply = JSON.parse(
      await this.redis.liveOpen(
        k.live,
        k.events,
        DEADLINES,
        auctionId,
        JSON.stringify(lot),
        lot.playerId,
        lot.basePrice,
        lot.overseas ? 1 : 0,
        openMs,
      ),
    ) as { ok: boolean; seq?: number };
    if (!reply.ok) return null;
    await this.redis.hset(k.live, 'lastLot', lot.lot);
    return reply.seq ?? null;
  }

  async close(
    auctionId: string,
    options: { force: boolean; unsold?: boolean },
  ): Promise<LiveResult | null> {
    const k = keys(auctionId);
    const reply = await this.redis.liveClose(
      k.live,
      k.teams,
      k.events,
      DEADLINES,
      auctionId,
      options.force ? 1 : 0,
      options.unsold ? 'unsold' : '',
    );
    return reply ? (JSON.parse(reply) as LiveResult) : null;
  }

  async pause(auctionId: string, action: 'pause' | 'resume'): Promise<boolean> {
    const k = keys(auctionId);
    return (await this.redis.livePause(k.live, k.events, DEADLINES, auctionId, action)) !== null;
  }

  async end(auctionId: string): Promise<boolean> {
    const k = keys(auctionId);
    return (await this.redis.liveEnd(k.live, k.events, DEADLINES, auctionId)) !== null;
  }

  // Auctions whose open lot is due to close, by this node's clock; the close script re-checks
  // against Redis time, so an early guess here is harmless
  async due(now: number): Promise<string[]> {
    return this.redis.zrangebyscore(DEADLINES, 0, now, 'LIMIT', 0, 50);
  }
}
