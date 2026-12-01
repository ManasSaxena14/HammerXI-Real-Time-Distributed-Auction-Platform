import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

export const roomOf = (auctionId: string) => `auction:${auctionId}`;

// Broadcasts to everyone watching an auction. The gateway attaches the Socket.IO server once
// the HTTP server exists; until then there is nobody to tell.
@Injectable()
export class LiveHub {
  private io: Server | null = null;

  attach(io: Server): void {
    this.io = io;
  }

  emit(auctionId: string, event: string, payload: unknown): void {
    this.io?.to(roomOf(auctionId)).emit(event, payload);
  }
}
