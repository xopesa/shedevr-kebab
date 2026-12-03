ALTER TABLE `delivery_zones` ADD `fee_negotiable` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `delivery_zones` ADD `note` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `delivery_fee_negotiable` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `delivery_zone_name` text;