-- How lots are bid for: open ascending bids, or one sealed bid per team with the highest winning
ALTER TABLE auctions ADD COLUMN format text NOT NULL DEFAULT 'open' CHECK (format IN ('open', 'sealed'));
--> statement-breakpoint
ALTER TABLE auction_events DROP CONSTRAINT auction_events_type_check;
--> statement-breakpoint
ALTER TABLE auction_events ADD CONSTRAINT auction_events_type_check
  CHECK (type IN ('open', 'bid', 'seal', 'sold', 'unsold', 'pause', 'resume', 'end', 'undo'));
