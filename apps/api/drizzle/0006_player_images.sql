-- A photo per player: an https URL or a file served by the web app. Null shows an initials badge.
ALTER TABLE players ADD COLUMN image_url text;
