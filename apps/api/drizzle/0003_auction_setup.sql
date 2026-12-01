-- Auctions belong to an organisation; franchises and players belong to an auction. Child tables
-- repeat organization_id and reference (auction id, organisation id) together, so a row can never
-- point at another tenant's auction and every table can carry the same tenant policy.
CREATE TABLE auctions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'ready', 'live', 'paused', 'completed')),
  purse bigint NOT NULL CHECK (purse > 0),
  squad_min integer NOT NULL CHECK (squad_min >= 1),
  squad_max integer NOT NULL CHECK (squad_max >= squad_min),
  overseas_max integer NOT NULL CHECK (overseas_max BETWEEN 0 AND squad_max),
  home_country text NOT NULL,
  increments jsonb NOT NULL CHECK (jsonb_typeof(increments) = 'array'),
  preset_id text,
  -- Bumped on every change to the auction row; writers send the version they saw
  version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, name)
);
--> statement-breakpoint
CREATE TABLE franchises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9]{2,5}$'),
  primary_color text NOT NULL CHECK (primary_color ~ '^#[0-9a-f]{6}$'),
  secondary_color text NOT NULL CHECK (secondary_color ~ '^#[0-9a-f]{6}$'),
  logo_url text,
  owner_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE,
  UNIQUE (auction_id, code),
  UNIQUE (auction_id, name)
);
--> statement-breakpoint
-- A person runs at most one franchise in an auction
CREATE UNIQUE INDEX franchises_one_per_owner_idx ON franchises (auction_id, owner_user_id)
  WHERE owner_user_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  -- Stable key from the imported file, so importing the same file twice changes nothing
  external_ref text NOT NULL CHECK (char_length(external_ref) BETWEEN 1 AND 80),
  lot integer NOT NULL CHECK (lot > 0),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  role text NOT NULL CHECK (role IN ('batter', 'wicket_keeper', 'all_rounder', 'bowler')),
  country text NOT NULL,
  overseas boolean NOT NULL,
  capped boolean NOT NULL,
  base_price bigint NOT NULL CHECK (base_price > 0),
  set_name text,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold', 'unsold')),
  franchise_id uuid REFERENCES franchises (id) ON DELETE RESTRICT,
  sold_price bigint CHECK (sold_price > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE,
  -- A sold player has a buyer and a price; nobody else does
  CHECK ((status = 'sold') = (franchise_id IS NOT NULL AND sold_price IS NOT NULL)),
  UNIQUE (auction_id, external_ref),
  -- Also serves keyset pagination in lot order
  UNIQUE (auction_id, lot)
);
--> statement-breakpoint
CREATE INDEX players_pool_idx ON players (auction_id, status, role);
--> statement-breakpoint
CREATE INDEX players_squad_idx ON players (franchise_id) WHERE franchise_id IS NOT NULL;
--> statement-breakpoint
-- Double-entry purse ledger. Every transaction moves money between a franchise's purse and the
-- auction treasury, both legs tagged with the franchise, and must sum to zero. Balances are never
-- stored; they are the sum of the legs. Rows are only ever appended.
CREATE TABLE purse_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  txn_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  auction_id uuid NOT NULL,
  franchise_id uuid NOT NULL REFERENCES franchises (id) ON DELETE CASCADE,
  account text NOT NULL CHECK (account IN ('purse', 'treasury')),
  kind text NOT NULL CHECK (kind IN ('allocation', 'adjustment', 'hold', 'release', 'settlement')),
  amount bigint NOT NULL CHECK (amount <> 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX purse_ledger_franchise_idx ON purse_ledger (franchise_id, account);
--> statement-breakpoint
CREATE INDEX purse_ledger_txn_idx ON purse_ledger (txn_id);
--> statement-breakpoint
-- Checked at commit, once every leg of the transaction has been written
CREATE FUNCTION purse_ledger_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT sum(amount) FROM purse_ledger WHERE txn_id = NEW.txn_id) <> 0 THEN
    RAISE EXCEPTION 'purse ledger transaction % does not balance', NEW.txn_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER purse_ledger_balanced AFTER INSERT ON purse_ledger
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION purse_ledger_balanced();
--> statement-breakpoint
ALTER TABLE auctions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE auctions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auctions_tenant ON auctions
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
--> statement-breakpoint
ALTER TABLE franchises ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE franchises FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY franchises_tenant ON franchises
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
--> statement-breakpoint
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE players FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY players_tenant ON players
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
--> statement-breakpoint
ALTER TABLE purse_ledger ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE purse_ledger FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Read and append only: with no update or delete policy, those statements match no rows
CREATE POLICY purse_ledger_read ON purse_ledger FOR SELECT USING (organization_id = app_org_id());
--> statement-breakpoint
CREATE POLICY purse_ledger_append ON purse_ledger FOR INSERT WITH CHECK (organization_id = app_org_id());
