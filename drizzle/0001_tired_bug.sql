CREATE TABLE `businesses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`slug` varchar(80) NOT NULL,
	`name` varchar(160) NOT NULL,
	`type` enum('cafe','bakery') NOT NULL DEFAULT 'cafe',
	`tagline` varchar(200),
	`description` text,
	`neighborhood` varchar(160),
	`address` text,
	`hours` json NOT NULL,
	`phone` varchar(40),
	`whatsapp` varchar(40),
	`language` enum('en','kn') NOT NULL DEFAULT 'en',
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`publishedAt` timestamp,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `businesses_id` PRIMARY KEY(`id`),
	CONSTRAINT `businesses_slug_idx` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `connections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`provider` enum('email','whatsapp','sheets') NOT NULL,
	`status` enum('not_connected','connected') NOT NULL DEFAULT 'not_connected',
	`label` varchar(160),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `connections_id` PRIMARY KEY(`id`),
	CONSTRAINT `connections_unique_idx` UNIQUE(`businessId`,`provider`)
);
--> statement-breakpoint
CREATE TABLE `content_drafts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`kind` enum('storefront','promo','translation','reply') NOT NULL,
	`language` enum('en','kn') NOT NULL DEFAULT 'en',
	`title` varchar(200),
	`payload` json NOT NULL,
	`claims` json NOT NULL,
	`status` enum('draft','approved','needs_review') NOT NULL DEFAULT 'draft',
	`sourceId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `content_drafts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`phone` varchar(40),
	`email` varchar(320),
	`message` text NOT NULL,
	`language` enum('en','kn') NOT NULL DEFAULT 'en',
	`category` varchar(60),
	`categoryReason` varchar(400),
	`draftReply` text,
	`status` enum('new','awaiting_approval','approved','closed') NOT NULL DEFAULT 'new',
	`reminderDueAt` timestamp,
	`reminderNote` varchar(400),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leads_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`storageKey` varchar(512) NOT NULL,
	`caption` varchar(200),
	`captionKn` varchar(300),
	`kind` enum('upload','generated') NOT NULL DEFAULT 'upload',
	`approved` boolean NOT NULL DEFAULT false,
	`isHero` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `media_assets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `menu_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`nameKn` varchar(200),
	`description` varchar(300),
	`price` int NOT NULL,
	`category` varchar(60) NOT NULL DEFAULT 'Drinks',
	`isHighlight` boolean NOT NULL DEFAULT false,
	`position` int NOT NULL DEFAULT 0,
	CONSTRAINT `menu_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promo_videos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`language` enum('en','kn') NOT NULL DEFAULT 'en',
	`storageKey` varchar(512) NOT NULL,
	`mimeType` varchar(60) NOT NULL DEFAULT 'video/mp4',
	`durationSeconds` int NOT NULL DEFAULT 30,
	`width` int NOT NULL DEFAULT 720,
	`height` int NOT NULL DEFAULT 1280,
	`storyboard` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `promo_videos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `seed_meta` (
	`key` varchar(64) NOT NULL,
	`value` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `seed_meta_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `workflow_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workflowId` int NOT NULL,
	`businessId` int NOT NULL,
	`leadId` int,
	`trigger` enum('enquiry','test','manual') NOT NULL,
	`status` enum('running','success','failed','awaiting_approval','needs_connection') NOT NULL DEFAULT 'running',
	`dedupeKey` varchar(160) NOT NULL,
	`steps` json NOT NULL,
	`result` text,
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`finishedAt` timestamp,
	CONSTRAINT `workflow_runs_id` PRIMARY KEY(`id`),
	CONSTRAINT `runs_dedupe_idx` UNIQUE(`dedupeKey`)
);
--> statement-breakpoint
CREATE TABLE `workflows` (
	`id` int AUTO_INCREMENT NOT NULL,
	`businessId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`description` text,
	`status` enum('draft','test','needs_connection','live','paused','error') NOT NULL DEFAULT 'draft',
	`nodes` json NOT NULL,
	`edges` json NOT NULL,
	`request` json NOT NULL,
	`aiSummary` text,
	`missingDetails` json,
	`followUpQuestion` text,
	`requirements` json,
	`frequencyPerMonth` int NOT NULL DEFAULT 0,
	`minutesPerTask` int NOT NULL DEFAULT 0,
	`isDefault` boolean NOT NULL DEFAULT false,
	`lastTestedAt` timestamp,
	`lastRunAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workflows_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `businesses_owner_idx` ON `businesses` (`ownerId`);--> statement-breakpoint
CREATE INDEX `content_business_kind_idx` ON `content_drafts` (`businessId`,`kind`,`language`);--> statement-breakpoint
CREATE INDEX `leads_business_idx` ON `leads` (`businessId`,`status`);--> statement-breakpoint
CREATE INDEX `media_business_idx` ON `media_assets` (`businessId`);--> statement-breakpoint
CREATE INDEX `menu_business_idx` ON `menu_items` (`businessId`);--> statement-breakpoint
CREATE INDEX `promo_business_idx` ON `promo_videos` (`businessId`,`language`);--> statement-breakpoint
CREATE INDEX `runs_workflow_idx` ON `workflow_runs` (`workflowId`);--> statement-breakpoint
CREATE INDEX `runs_business_idx` ON `workflow_runs` (`businessId`);--> statement-breakpoint
CREATE INDEX `workflows_business_idx` ON `workflows` (`businessId`);