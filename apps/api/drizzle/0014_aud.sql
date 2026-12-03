ALTER TABLE auctions DROP CONSTRAINT IF EXISTS auctions_currency_check;
--> statement-breakpoint
ALTER TABLE auctions ADD CONSTRAINT auctions_currency_check CHECK (currency IN ('INR', 'EUR', 'GBP', 'USD', 'AUD'));
