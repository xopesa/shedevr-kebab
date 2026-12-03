CREATE TABLE `addresses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`label` text,
	`address_line` text NOT NULL,
	`entrance` text,
	`floor` text,
	`apartment` text,
	`landmark` text,
	`lat` real,
	`lng` real,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `addresses_user_idx` ON `addresses` (`user_id`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`image_key` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE INDEX `categories_sort_idx` ON `categories` (`is_active`,`sort_order`);--> statement-breakpoint
CREATE TABLE `daily_counters` (
	`location_id` integer NOT NULL,
	`business_date` text NOT NULL,
	`last_number` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`location_id`, `business_date`),
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `delivery_zones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`location_id` integer NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'radius' NOT NULL,
	`radius_meters` integer,
	`polygon` text,
	`delivery_fee` integer DEFAULT 0 NOT NULL,
	`min_order_amount` integer DEFAULT 0 NOT NULL,
	`free_delivery_from` integer,
	`eta_minutes` integer DEFAULT 45 NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "delivery_zones_fee_chk" CHECK("delivery_zones"."delivery_fee" >= 0)
);
--> statement-breakpoint
CREATE INDEX `delivery_zones_location_idx` ON `delivery_zones` (`location_id`,`is_active`);--> statement-breakpoint
CREATE TABLE `locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`phone` text,
	`lat` real,
	`lng` real,
	`timezone` text DEFAULT 'Asia/Tashkent' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`is_accepting_orders` integer DEFAULT true NOT NULL,
	`delivery_enabled` integer DEFAULT true NOT NULL,
	`pickup_enabled` integer DEFAULT true NOT NULL,
	`pickup_eta_minutes` integer DEFAULT 20 NOT NULL,
	`min_order_amount` integer DEFAULT 0 NOT NULL,
	`orders_chat_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `locations_slug_unique` ON `locations` (`slug`);--> statement-breakpoint
CREATE TABLE `menu_item_modifier_groups` (
	`menu_item_id` integer NOT NULL,
	`group_id` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`min_select_override` integer,
	`max_select_override` integer,
	PRIMARY KEY(`menu_item_id`, `group_id`),
	FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `modifier_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mimg_group_idx` ON `menu_item_modifier_groups` (`group_id`);--> statement-breakpoint
CREATE TABLE `menu_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`price` integer NOT NULL,
	`old_price` integer,
	`image_key` text,
	`weight_grams` integer,
	`tags` text DEFAULT '[]' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`is_available` integer DEFAULT true NOT NULL,
	`stop_listed_at` integer,
	`stop_listed_by` integer,
	`stock_qty` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`stop_listed_by`) REFERENCES `staff_members`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "menu_items_price_chk" CHECK("menu_items"."price" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `menu_items_slug_unique` ON `menu_items` (`slug`);--> statement-breakpoint
CREATE INDEX `menu_items_category_idx` ON `menu_items` (`category_id`,`is_active`,`sort_order`);--> statement-breakpoint
CREATE TABLE `modifier_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`internal_name` text,
	`selection` text DEFAULT 'multiple' NOT NULL,
	`min_select` integer DEFAULT 0 NOT NULL,
	`max_select` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "modifier_groups_minmax_chk" CHECK("modifier_groups"."min_select" >= 0 AND ("modifier_groups"."max_select" IS NULL OR "modifier_groups"."max_select" >= "modifier_groups"."min_select"))
);
--> statement-breakpoint
CREATE TABLE `modifiers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` integer NOT NULL,
	`name` text NOT NULL,
	`price_delta` integer DEFAULT 0 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`max_quantity` integer DEFAULT 1 NOT NULL,
	`is_available` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `modifier_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "modifiers_qty_chk" CHECK("modifiers"."max_quantity" >= 1)
);
--> statement-breakpoint
CREATE INDEX `modifiers_group_idx` ON `modifiers` (`group_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `order_item_modifiers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_item_id` integer NOT NULL,
	`modifier_id` integer,
	`group_name` text NOT NULL,
	`name` text NOT NULL,
	`price_delta` integer DEFAULT 0 NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`modifier_id`) REFERENCES `modifiers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `oim_order_item_idx` ON `order_item_modifiers` (`order_item_id`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`menu_item_id` integer,
	`name` text NOT NULL,
	`unit_price` integer NOT NULL,
	`modifiers_total` integer DEFAULT 0 NOT NULL,
	`quantity` integer NOT NULL,
	`line_total` integer NOT NULL,
	`comment` text,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "order_items_qty_chk" CHECK("order_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `order_items_menu_item_idx` ON `order_items` (`menu_item_id`);--> statement-breakpoint
CREATE TABLE `order_notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`chat_id` integer NOT NULL,
	`message_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `order_notifications_order_idx` ON `order_notifications` (`order_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `order_notifications_msg_uq` ON `order_notifications` (`chat_id`,`message_id`);--> statement-breakpoint
CREATE TABLE `order_status_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`actor_type` text NOT NULL,
	`staff_id` integer,
	`via` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`staff_id`) REFERENCES `staff_members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `osh_order_idx` ON `order_status_history` (`order_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`public_id` text NOT NULL,
	`daily_number` integer NOT NULL,
	`business_date` text NOT NULL,
	`location_id` integer NOT NULL,
	`user_id` integer,
	`idempotency_key` text,
	`type` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`source` text NOT NULL,
	`payment_method` text NOT NULL,
	`payment_status` text DEFAULT 'unpaid' NOT NULL,
	`paid_at` integer,
	`customer_name` text NOT NULL,
	`customer_phone` text NOT NULL,
	`address_id` integer,
	`address_line` text,
	`entrance` text,
	`floor` text,
	`apartment` text,
	`landmark` text,
	`lat` real,
	`lng` real,
	`delivery_zone_id` integer,
	`comment` text,
	`change_from` integer,
	`subtotal` integer NOT NULL,
	`delivery_fee` integer DEFAULT 0 NOT NULL,
	`discount_total` integer DEFAULT 0 NOT NULL,
	`total` integer NOT NULL,
	`items_count` integer NOT NULL,
	`confirmed_by` integer,
	`courier_id` integer,
	`scheduled_for` integer,
	`estimated_ready_at` integer,
	`cancel_reason` text,
	`confirmed_at` integer,
	`ready_at` integer,
	`delivering_at` integer,
	`completed_at` integer,
	`cancelled_at` integer,
	`customer_message_id` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`address_id`) REFERENCES `addresses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`delivery_zone_id`) REFERENCES `delivery_zones`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`confirmed_by`) REFERENCES `staff_members`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`courier_id`) REFERENCES `staff_members`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "orders_total_chk" CHECK("orders"."total" >= 0 AND "orders"."subtotal" >= 0),
	CONSTRAINT "orders_phone_chk" CHECK(length("orders"."customer_phone") = 13 AND "orders"."customer_phone" GLOB '+998[0-9]*'),
	CONSTRAINT "orders_delivery_addr_chk" CHECK("orders"."type" <> 'delivery' OR "orders"."address_line" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_public_id_unique` ON `orders` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_idempotency_key_unique` ON `orders` (`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_daily_number_uq` ON `orders` (`location_id`,`business_date`,`daily_number`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`location_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_updated_idx` ON `orders` (`location_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `orders_user_idx` ON `orders` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_business_date_idx` ON `orders` (`business_date`,`status`);--> statement-breakpoint
CREATE INDEX `orders_courier_idx` ON `orders` (`courier_id`,`status`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_by` integer,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`updated_by`) REFERENCES `staff_members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `staff_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`telegram_id` integer NOT NULL,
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
CREATE UNIQUE INDEX `staff_members_telegram_id_unique` ON `staff_members` (`telegram_id`);--> statement-breakpoint
CREATE INDEX `staff_role_idx` ON `staff_members` (`role`,`is_active`);--> statement-breakpoint
CREATE TABLE `telegram_updates` (
	`update_id` integer PRIMARY KEY NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`telegram_id` integer NOT NULL,
	`username` text,
	`first_name` text,
	`last_name` text,
	`photo_url` text,
	`phone` text,
	`phone_verified` integer DEFAULT false NOT NULL,
	`locale` text DEFAULT 'uz' NOT NULL,
	`can_message` integer DEFAULT false NOT NULL,
	`is_blocked` integer DEFAULT false NOT NULL,
	`last_seen_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_telegram_id_unique` ON `users` (`telegram_id`);--> statement-breakpoint
CREATE INDEX `users_phone_idx` ON `users` (`phone`);--> statement-breakpoint
CREATE TABLE `working_hours` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`location_id` integer NOT NULL,
	`weekday` integer NOT NULL,
	`opens_at` text NOT NULL,
	`closes_at` text NOT NULL,
	`is_closed` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "working_hours_weekday_chk" CHECK("working_hours"."weekday" BETWEEN 0 AND 6)
);
--> statement-breakpoint
CREATE INDEX `working_hours_location_idx` ON `working_hours` (`location_id`,`weekday`);