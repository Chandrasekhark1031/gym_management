CREATE TABLE `gym_email_events` (
  `owner_id` text NOT NULL,
  `id` text NOT NULL,
  `customer_id` text,
  `recipient` text NOT NULL,
  `type` text NOT NULL,
  `subject` text NOT NULL,
  `status` text NOT NULL,
  `created_at` text NOT NULL,
  `provider_id` text,
  `error_code` text,
  PRIMARY KEY(`owner_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `idx_email_events_history` ON `gym_email_events` (`owner_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `gym_password_reset_tokens` (
  `account_id` text PRIMARY KEY NOT NULL REFERENCES `gym_login_accounts`(`id`) ON DELETE CASCADE,
  `token_hash` text NOT NULL,
  `expires_at` integer NOT NULL,
  `account_email` text NOT NULL,
  `password_hash` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_reset_token_hash` ON `gym_password_reset_tokens` (`token_hash`);
