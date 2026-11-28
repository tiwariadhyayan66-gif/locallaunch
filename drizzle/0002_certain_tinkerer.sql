ALTER TABLE `promo_videos` MODIFY COLUMN `storageKey` varchar(512) NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE `promo_videos` ADD `status` enum('rendering','ready','failed') DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE `promo_videos` ADD `error` text;