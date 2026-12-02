-- The permanent record of everything that happened in a live auction, one row per sequence number.
-- Redis decides and orders events; a worker copies them here. Rows are append-only, and writing the
-- same event twice is harmless, so the worker may retry freely.
CREATE TABLE auction_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL,
  auction_id uuid NOT NULL,
  seq integer NOT NULL,
  type text NOT NULL CHECK (type IN ('open', 'bid', 'sold', 'unsold', 'pause', 'resume', 'end', 'undo')),
  payload jsonb NOT NULL DEFAULT '{}',
  occurred_at timestamptz NOT NULL,
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE,
  UNIQUE (auction_id, seq)
);
--> statement-breakpoint
-- A saved replay result, so rebuilding a long auction starts near its end instead of at lot one
CREATE TABLE auction_snapshots (
  auction_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  seq integer NOT NULL,
  state jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (auction_id, seq),
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE auction_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE auction_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auction_events_read ON auction_events FOR SELECT USING (organization_id = app_org_id());
--> statement-breakpoint
CREATE POLICY auction_events_append ON auction_events FOR INSERT WITH CHECK (organization_id = app_org_id());
--> statement-breakpoint
ALTER TABLE auction_snapshots ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE auction_snapshots FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auction_snapshots_tenant ON auction_snapshots
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
