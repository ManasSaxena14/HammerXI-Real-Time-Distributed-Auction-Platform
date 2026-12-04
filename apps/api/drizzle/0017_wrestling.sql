-- Wrestling joins as a fun sport, with four ring styles in place of positions
ALTER TABLE auctions DROP CONSTRAINT auctions_sport_check;
--> statement-breakpoint
ALTER TABLE auctions ADD CONSTRAINT auctions_sport_check CHECK (sport IN ('cricket', 'football', 'kabaddi', 'basketball', 'wrestling'));
--> statement-breakpoint
ALTER TABLE players DROP CONSTRAINT players_role_check;
--> statement-breakpoint
ALTER TABLE players ADD CONSTRAINT players_role_check CHECK (role IN (
  'batter', 'wicket_keeper', 'all_rounder', 'bowler',
  'goalkeeper', 'defender', 'midfielder', 'forward', 'coach',
  'raider', 'kabaddi_defender', 'kabaddi_all_rounder',
  'point_guard', 'shooting_guard', 'small_forward', 'power_forward', 'center',
  'powerhouse', 'high_flyer', 'technician', 'brawler'
));
