-- A room can be shared as a link. Its code lets someone outside the league see the room's teams
-- and join; it is random, so a room cannot be found without being given the link.
ALTER TABLE auctions ADD COLUMN join_code text NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
--> statement-breakpoint
CREATE UNIQUE INDEX auctions_join_code_idx ON auctions (join_code);
--> statement-breakpoint
CREATE FUNCTION app_room_code() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.room_code', true), '') $$;
--> statement-breakpoint
CREATE POLICY auctions_room_code ON auctions FOR SELECT USING (join_code = app_room_code());
