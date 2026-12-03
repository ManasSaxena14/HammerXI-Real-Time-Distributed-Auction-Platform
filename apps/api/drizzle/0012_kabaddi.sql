-- Kabaddi joins cricket and football, with raiders, defenders and all-rounders of its own
ALTER TABLE auctions DROP CONSTRAINT auctions_sport_check;
--> statement-breakpoint
ALTER TABLE auctions ADD CONSTRAINT auctions_sport_check CHECK (sport IN ('cricket', 'football', 'kabaddi'));
--> statement-breakpoint
ALTER TABLE players DROP CONSTRAINT players_role_check;
--> statement-breakpoint
ALTER TABLE players ADD CONSTRAINT players_role_check CHECK (role IN (
  'batter', 'wicket_keeper', 'all_rounder', 'bowler',
  'goalkeeper', 'defender', 'midfielder', 'forward', 'coach',
  'raider', 'kabaddi_defender', 'kabaddi_all_rounder'
));
