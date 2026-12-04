-- Unsold players get a second round by default, as in a real auction; rooms not yet running take it too
ALTER TABLE auctions ALTER COLUMN unsold_return SET DEFAULT true;
UPDATE auctions SET unsold_return = true WHERE status IN ('draft', 'ready');
