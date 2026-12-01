-- Sign-in moves to Neon Auth. This table keeps a local copy of each user, updated from the
-- verified token on their requests, so organisations can reference and join users directly.
DROP TABLE refresh_tokens;
--> statement-breakpoint
DROP TABLE sessions;
--> statement-breakpoint
DROP TABLE user_tokens;
--> statement-breakpoint
DROP TABLE oauth_accounts;
--> statement-breakpoint
ALTER TABLE users DROP COLUMN password_hash;
--> statement-breakpoint
ALTER TABLE users DROP COLUMN email_verified_at;
--> statement-breakpoint
ALTER TABLE users ALTER COLUMN id DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
