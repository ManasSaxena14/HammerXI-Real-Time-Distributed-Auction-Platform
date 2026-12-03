-- Football squads can include a head coach, bought in the auction like any player
ALTER TABLE players DROP CONSTRAINT players_role_check;
--> statement-breakpoint
ALTER TABLE players ADD CONSTRAINT players_role_check CHECK (role IN (
  'batter', 'wicket_keeper', 'all_rounder', 'bowler',
  'goalkeeper', 'defender', 'midfielder', 'forward', 'coach'
));
--> statement-breakpoint
-- What a team does with the squad it bought: a cricket batting order, or a football formation with
-- a player in each position and a head coach. One sheet per team, kept as a document because its
-- shape depends on the sport.
CREATE TABLE team_sheets (
  franchise_id uuid PRIMARY KEY REFERENCES franchises (id) ON DELETE CASCADE,
  auction_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  sheet jsonb NOT NULL,
  updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (auction_id, organization_id) REFERENCES auctions (id, organization_id) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE team_sheets ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE team_sheets FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY team_sheets_tenant ON team_sheets
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
