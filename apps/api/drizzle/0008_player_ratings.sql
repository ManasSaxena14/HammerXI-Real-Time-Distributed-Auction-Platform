-- A rating out of 100 within the player's own profile, their bowling style where it applies, and
-- career statistics. All three are optional: a player added by hand has none.
ALTER TABLE players ADD COLUMN rating integer CHECK (rating BETWEEN 1 AND 100);
--> statement-breakpoint
ALTER TABLE players ADD COLUMN style text CHECK (style IN ('pace', 'spin'));
--> statement-breakpoint
ALTER TABLE players ADD COLUMN stats jsonb;
