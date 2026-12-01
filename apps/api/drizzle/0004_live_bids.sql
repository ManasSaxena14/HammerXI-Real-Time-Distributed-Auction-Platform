-- Accepted bids. Redis decides bids atomically; this is the permanent record, one row per
-- sequence number, so writing the same bid twice is harmless.
CREATE TABLE bids (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL,
  auction_id uuid NOT NULL,
  player_id uuid NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  franchise_id uuid NOT NULL REFERENCES franchises (id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  seq integer NOT NULL,
  placed_by uuid REFERENCES users (id) ON DELETE SET NULL,
  placed_at timestamptz NOT NULL,
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE,
  UNIQUE (auction_id, seq)
);
--> statement-breakpoint
CREATE INDEX bids_player_idx ON bids (player_id, seq DESC);
--> statement-breakpoint
ALTER TABLE bids ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE bids FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY bids_tenant ON bids
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
