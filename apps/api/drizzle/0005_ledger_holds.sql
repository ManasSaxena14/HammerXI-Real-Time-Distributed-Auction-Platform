-- A third account holds money reserved for an open bid. A hold moves it from the purse into
-- "held"; releasing moves it back; settling a held amount moves it to the treasury.
ALTER TABLE purse_ledger DROP CONSTRAINT purse_ledger_account_check;
--> statement-breakpoint
ALTER TABLE purse_ledger ADD CONSTRAINT purse_ledger_account_check
  CHECK (account IN ('purse', 'held', 'treasury'));
--> statement-breakpoint
-- Checked at commit like the balance rule: neither the spendable purse nor the held amount of any
-- franchise may end a transaction below zero, whatever wrote the rows.
CREATE FUNCTION purse_ledger_nonnegative() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM purse_ledger
    WHERE franchise_id = NEW.franchise_id AND account IN ('purse', 'held')
    GROUP BY account HAVING sum(amount) < 0
  ) THEN
    RAISE EXCEPTION 'purse ledger would overdraw franchise %', NEW.franchise_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER purse_ledger_nonnegative AFTER INSERT ON purse_ledger
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION purse_ledger_nonnegative();
