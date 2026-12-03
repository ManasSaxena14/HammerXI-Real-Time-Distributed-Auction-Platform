-- Rules chosen in the control room before an auction starts: the clock after each bid, whether
-- unsold players come back, whether upcoming players stay hidden, and which mode is being played
ALTER TABLE auctions ADD COLUMN bid_seconds integer CHECK (bid_seconds BETWEEN 3 AND 60);
--> statement-breakpoint
ALTER TABLE auctions ADD COLUMN unsold_return boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE auctions ADD COLUMN hide_upcoming boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE auctions ADD COLUMN mode text CHECK (mode IN ('mega', 'mini', 'small'));
