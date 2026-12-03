-- Вход в админку по логину и паролю вместо Telegram.
-- Старые записи сотрудников (только Telegram ID, без пароля) не переносятся: войти с ними нельзя.
-- Учётная запись по умолчанию (admin) создаётся сидом: npm run db:seed:remote.
-- Ссылки на сотрудников в orders/order_status_history станут NULL (ON DELETE SET NULL), сами заказы не меняются.
DROP TABLE `staff_members`;--> statement-breakpoint
CREATE TABLE `staff_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`session_version` integer DEFAULT 1 NOT NULL,
	`must_change_password` integer DEFAULT false NOT NULL,
	`failed_logins` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`last_login_at` integer,
	`telegram_id` integer,
	`user_id` integer,
	`display_name` text NOT NULL,
	`role` text NOT NULL,
	`location_id` integer,
	`is_active` integer DEFAULT true NOT NULL,
	`added_by` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_members_username_unique` ON `staff_members` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `staff_members_telegram_id_unique` ON `staff_members` (`telegram_id`);--> statement-breakpoint
CREATE INDEX `staff_role_idx` ON `staff_members` (`role`,`is_active`);
