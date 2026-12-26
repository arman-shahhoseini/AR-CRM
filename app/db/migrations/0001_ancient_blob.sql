ALTER TABLE `bookings` ADD COLUMN `paymentStatus` varchar(20) NOT NULL DEFAULT 'unpaid'
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `paidAt` timestamp
--> statement-breakpoint
ALTER TABLE `bookings` ADD COLUMN `paymentMethod` varchar(32)
--> statement-breakpoint
CREATE TABLE `files` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`key` varchar(512) NOT NULL,
	`name` varchar(255) NOT NULL,
	`size` int NOT NULL,
	`contentType` varchar(120) NOT NULL,
	`taskId` bigint unsigned,
	`customerId` bigint unsigned,
	`projectId` bigint unsigned,
	`uploadedByMemberId` bigint unsigned,
	`uploadedByUserId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `files_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `files_key_uq` ON `files` (`key`);
--> statement-breakpoint
CREATE INDEX `files_org_task_idx` ON `files` (`orgId`,`taskId`);
--> statement-breakpoint
CREATE TABLE `financeTransactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`branchId` bigint unsigned,
	`type` varchar(16) NOT NULL DEFAULT 'income',
	`category` varchar(80) NOT NULL DEFAULT 'عمومی',
	`title` varchar(255) NOT NULL,
	`amount` bigint NOT NULL,
	`paymentMethod` varchar(32) NOT NULL DEFAULT 'cash',
	`status` varchar(20) NOT NULL DEFAULT 'paid',
	`invoiceNumber` varchar(64),
	`customerId` bigint unsigned,
	`originType` varchar(32) NOT NULL DEFAULT 'manual',
	`originId` bigint unsigned,
	`notes` text,
	`occurredAt` timestamp NOT NULL DEFAULT (now()),
	`createdByMemberId` bigint unsigned,
	`idempotencyKey` varchar(128),
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `financeTransactions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `fin_org_idem_uq` ON `financeTransactions` (`orgId`,`idempotencyKey`);
--> statement-breakpoint
CREATE INDEX `fin_org_type_date_idx` ON `financeTransactions` (`orgId`,`type`,`status`,`occurredAt`);
--> statement-breakpoint
CREATE INDEX `fin_org_origin_idx` ON `financeTransactions` (`orgId`,`originType`,`originId`);
--> statement-breakpoint
ALTER TABLE `shifts` ADD COLUMN `checkInAt` timestamp
--> statement-breakpoint
ALTER TABLE `shifts` ADD COLUMN `checkOutAt` timestamp
--> statement-breakpoint
CREATE TABLE `taskComments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`taskId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned,
	`authorName` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `taskComments_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `task_comment_org_task_idx` ON `taskComments` (`orgId`,`taskId`);
