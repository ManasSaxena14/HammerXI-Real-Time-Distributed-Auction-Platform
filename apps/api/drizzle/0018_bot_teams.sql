-- A team nobody took can be handed to the server, which bids for it
ALTER TABLE franchises ADD COLUMN bot boolean NOT NULL DEFAULT false;
