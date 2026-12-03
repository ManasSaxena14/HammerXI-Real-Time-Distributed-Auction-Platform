-- Auctions for any sport: each auction names its sport and the currency its purses are counted
-- in, and players can hold the positions of either sport
ALTER TABLE auctions ADD COLUMN sport text NOT NULL DEFAULT 'cricket' CHECK (sport IN ('cricket', 'football'));
--> statement-breakpoint
ALTER TABLE auctions ADD COLUMN currency text NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'EUR', 'GBP', 'USD'));
--> statement-breakpoint
ALTER TABLE players DROP CONSTRAINT players_role_check;
--> statement-breakpoint
ALTER TABLE players ADD CONSTRAINT players_role_check CHECK (role IN (
  'batter', 'wicket_keeper', 'all_rounder', 'bowler',
  'goalkeeper', 'defender', 'midfielder', 'forward'
));
