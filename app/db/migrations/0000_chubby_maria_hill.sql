CREATE TABLE `achievements` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`key` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`icon` varchar(40) NOT NULL DEFAULT 'award',
	`category` varchar(32) NOT NULL DEFAULT 'sales',
	`xpReward` int NOT NULL DEFAULT 100,
	`coinReward` int NOT NULL DEFAULT 0,
	`conditionType` varchar(48) NOT NULL,
	`conditionThreshold` int NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	CONSTRAINT `achievements_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `ach_org_key_uq` ON `achievements` (`orgId`,`key`);
--> statement-breakpoint
CREATE TABLE `activities` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`customerId` bigint unsigned,
	`dealId` bigint unsigned,
	`type` varchar(24) NOT NULL DEFAULT 'note',
	`title` varchar(255) NOT NULL,
	`body` text,
	`outcome` varchar(64),
	`createdByMemberId` bigint unsigned,
	`createdByName` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `activities_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `act_org_cust_idx` ON `activities` (`orgId`,`customerId`);
--> statement-breakpoint
CREATE TABLE `aiBriefs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`dateKey` varchar(16) NOT NULL,
	`content` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiBriefs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `aib_mem_date_uq` ON `aiBriefs` (`memberId`,`dateKey`);
--> statement-breakpoint
CREATE TABLE `aiConversations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiConversations_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `aic_org_mem_idx` ON `aiConversations` (`orgId`,`memberId`);
--> statement-breakpoint
CREATE TABLE `aiMessages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`conversationId` bigint unsigned NOT NULL,
	`role` varchar(16) NOT NULL,
	`content` text NOT NULL,
	`proposedActions` json NOT NULL,
	`model` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiMessages_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `aimsg_conv_idx` ON `aiMessages` (`conversationId`);
--> statement-breakpoint
CREATE TABLE `aiUsageLogs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned,
	`feature` varchar(40) NOT NULL,
	`model` varchar(64),
	`inputTokens` int NOT NULL DEFAULT 0,
	`outputTokens` int NOT NULL DEFAULT 0,
	`latencyMs` int NOT NULL DEFAULT 0,
	`status` varchar(24) NOT NULL,
	`errorType` varchar(64),
	`isPublicDemo` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `aiUsageLogs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `aiu_org_created_idx` ON `aiUsageLogs` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `apiKeys` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`prefix` varchar(24) NOT NULL,
	`keyHash` varchar(128) NOT NULL,
	`scopes` json NOT NULL,
	`lastUsedAt` timestamp,
	`revokedAt` timestamp,
	`createdByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `apiKeys_id` PRIMARY KEY(`id`),
	CONSTRAINT `apiKeys_keyHash_unique` UNIQUE(`keyHash`)
)
--> statement-breakpoint
CREATE INDEX `apikey_org_idx` ON `apiKeys` (`orgId`);
--> statement-breakpoint
CREATE TABLE `auditLogs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned,
	`actorUserId` bigint unsigned,
	`actorMemberId` bigint unsigned,
	`actorName` varchar(255),
	`action` varchar(80) NOT NULL,
	`entityType` varchar(48),
	`entityId` varchar(64),
	`summary` text,
	`metadata` json,
	`ip` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `auditLogs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `audit_org_created_idx` ON `auditLogs` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `audit_action_idx` ON `auditLogs` (`action`);
--> statement-breakpoint
CREATE TABLE `blogPosts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(160) NOT NULL,
	`title` varchar(255) NOT NULL,
	`excerpt` text NOT NULL,
	`content` text NOT NULL,
	`category` varchar(80) NOT NULL,
	`tags` json NOT NULL,
	`coverAccent` varchar(16) NOT NULL DEFAULT '#6334EB',
	`authorName` varchar(120) NOT NULL DEFAULT 'تیم پارامیس',
	`seoTitle` varchar(255),
	`seoDescription` text,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`publishedAt` timestamp,
	`readingMinutes` int NOT NULL DEFAULT 5,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `blogPosts_id` PRIMARY KEY(`id`),
	CONSTRAINT `blogPosts_slug_unique` UNIQUE(`slug`)
)
--> statement-breakpoint
CREATE INDEX `blog_status_idx` ON `blogPosts` (`status`);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`kind` varchar(24) NOT NULL DEFAULT 'appointment',
	`customerId` bigint unsigned,
	`customerName` varchar(255) NOT NULL,
	`customerPhone` varchar(32),
	`staffMemberId` bigint unsigned,
	`propertyId` bigint unsigned,
	`catalogItemId` bigint unsigned,
	`resourceLabel` varchar(64),
	`scheduledAt` timestamp NOT NULL,
	`endAt` timestamp NOT NULL,
	`durationMinutes` int NOT NULL DEFAULT 60,
	`partySize` int NOT NULL DEFAULT 1,
	`status` varchar(24) NOT NULL DEFAULT 'scheduled',
	`notes` text,
	`amount` bigint NOT NULL DEFAULT 0,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `bk_org_sched_idx` ON `bookings` (`orgId`,`scheduledAt`);
--> statement-breakpoint
CREATE INDEX `bk_org_staff_idx` ON `bookings` (`orgId`,`staffMemberId`,`scheduledAt`);
--> statement-breakpoint
CREATE INDEX `bk_org_status_idx` ON `bookings` (`orgId`,`status`);
--> statement-breakpoint
CREATE TABLE `branches` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`city` varchar(64),
	`address` text,
	`phone` varchar(32),
	`managerName` varchar(128),
	`isMain` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `branches_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `businessEvents` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`eventKey` varchar(180) NOT NULL,
	`eventType` varchar(48) NOT NULL,
	`memberId` bigint unsigned,
	`value` bigint NOT NULL DEFAULT 0,
	`payload` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `businessEvents_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `bevent_org_key_uq` ON `businessEvents` (`orgId`,`eventKey`);
--> statement-breakpoint
CREATE INDEX `bevent_org_type_idx` ON `businessEvents` (`orgId`,`eventType`);
--> statement-breakpoint
CREATE TABLE `catalogItems` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`sku` varchar(64),
	`name` varchar(255) NOT NULL,
	`category` varchar(120) NOT NULL DEFAULT 'عمومی',
	`kind` varchar(24) NOT NULL DEFAULT 'product',
	`price` bigint NOT NULL DEFAULT 0,
	`cost` bigint,
	`durationMinutes` int,
	`stockQty` int,
	`reorderPoint` int,
	`supplierId` bigint unsigned,
	`unit` varchar(24) NOT NULL DEFAULT 'عدد',
	`isAvailable` boolean NOT NULL DEFAULT true,
	`popularity` int NOT NULL DEFAULT 0,
	`variants` json NOT NULL,
	`addons` json NOT NULL,
	`customData` json NOT NULL,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `catalogItems_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `cat_org_cat_idx` ON `catalogItems` (`orgId`,`category`);
--> statement-breakpoint
CREATE INDEX `cat_org_kind_idx` ON `catalogItems` (`orgId`,`kind`);
--> statement-breakpoint
CREATE TABLE `cmsPages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`pageKey` varchar(120) NOT NULL,
	`seoTitle` varchar(255),
	`seoDescription` text,
	`heroTitle` varchar(255),
	`heroSubtitle` text,
	`extra` json NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cmsPages_id` PRIMARY KEY(`id`),
	CONSTRAINT `cmsPages_pageKey_unique` UNIQUE(`pageKey`)
)
--> statement-breakpoint
CREATE TABLE `communicationLogs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`channel` varchar(24) NOT NULL,
	`recipient` varchar(120) NOT NULL,
	`message` text NOT NULL,
	`provider` varchar(32) NOT NULL,
	`status` varchar(24) NOT NULL,
	`externalId` varchar(80),
	`createdByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `communicationLogs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `comm_org_created_idx` ON `communicationLogs` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `contactMessages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`email` varchar(320),
	`businessName` varchar(255),
	`industry` varchar(64),
	`message` text NOT NULL,
	`kind` varchar(24) NOT NULL DEFAULT 'contact',
	`status` varchar(24) NOT NULL DEFAULT 'new',
	`adminNote` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contactMessages_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `contracts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`contractNumber` varchar(40) NOT NULL,
	`kind` varchar(24) NOT NULL DEFAULT 'service',
	`title` varchar(255) NOT NULL,
	`customerId` bigint unsigned,
	`propertyId` bigint unsigned,
	`dealId` bigint unsigned,
	`agentMemberId` bigint unsigned,
	`value` bigint NOT NULL DEFAULT 0,
	`commissionRate` int NOT NULL DEFAULT 0,
	`commissionAmount` bigint NOT NULL DEFAULT 0,
	`status` varchar(24) NOT NULL DEFAULT 'draft',
	`startsAt` timestamp,
	`endsAt` timestamp,
	`signedAt` timestamp,
	`notes` text,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contracts_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `con_org_status_idx` ON `contracts` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `con_org_ends_idx` ON `contracts` (`orgId`,`endsAt`);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`percentOff` int NOT NULL,
	`maxUses` int NOT NULL DEFAULT 100,
	`usedCount` int NOT NULL DEFAULT 0,
	`validUntil` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
)
--> statement-breakpoint
CREATE TABLE `customRoles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`permissions` json NOT NULL,
	`isSystem` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customRoles_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`code` varchar(32) NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`email` varchar(320),
	`company` varchar(255),
	`city` varchar(64),
	`province` varchar(64),
	`address` text,
	`segment` varchar(24) NOT NULL DEFAULT 'new',
	`source` varchar(64) DEFAULT 'مستقیم',
	`tags` json NOT NULL,
	`notes` text,
	`loyaltyPoints` int NOT NULL DEFAULT 0,
	`totalSpend` bigint NOT NULL DEFAULT 0,
	`visitCount` int NOT NULL DEFAULT 0,
	`lastVisitAt` timestamp,
	`nextFollowUpAt` timestamp,
	`assignedToMemberId` bigint unsigned,
	`customData` json NOT NULL,
	`aiScore` int NOT NULL DEFAULT 50,
	`isSample` boolean NOT NULL DEFAULT false,
	`deletedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `customers_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `cust_org_seg_idx` ON `customers` (`orgId`,`segment`);
--> statement-breakpoint
CREATE INDEX `cust_org_phone_idx` ON `customers` (`orgId`,`phone`);
--> statement-breakpoint
CREATE INDEX `cust_org_del_idx` ON `customers` (`orgId`,`deletedAt`);
--> statement-breakpoint
CREATE TABLE `deals` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`customerId` bigint unsigned,
	`value` bigint NOT NULL DEFAULT 0,
	`stage` varchar(48) NOT NULL,
	`probability` int NOT NULL DEFAULT 20,
	`expectedCloseAt` timestamp,
	`closedAt` timestamp,
	`lostReason` text,
	`assignedToMemberId` bigint unsigned,
	`source` varchar(64) DEFAULT 'ورودی وب‌سایت',
	`notes` text,
	`commissionAmount` bigint NOT NULL DEFAULT 0,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `deals_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `deals_org_stage_idx` ON `deals` (`orgId`,`stage`);
--> statement-breakpoint
CREATE INDEX `deals_org_cust_idx` ON `deals` (`orgId`,`customerId`);
--> statement-breakpoint
CREATE TABLE `faqs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`category` varchar(80) NOT NULL DEFAULT 'عمومی',
	`sortOrder` int NOT NULL DEFAULT 0,
	`isPublished` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `faqs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`customerId` bigint unsigned,
	`customerName` varchar(255) NOT NULL,
	`rating` int NOT NULL,
	`channel` varchar(24) NOT NULL DEFAULT 'in_person',
	`comment` text,
	`response` text,
	`status` varchar(24) NOT NULL DEFAULT 'new',
	`relatedType` varchar(24),
	`createdByMemberId` bigint unsigned,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `feedback_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `fb_org_status_idx` ON `feedback` (`orgId`,`status`);
--> statement-breakpoint
CREATE TABLE `integrationLogs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`provider` varchar(48) NOT NULL,
	`action` varchar(64) NOT NULL,
	`status` varchar(24) NOT NULL,
	`requestSummary` text,
	`responseSummary` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `integrationLogs_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `ilog_org_created_idx` ON `integrationLogs` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `integrations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`provider` varchar(48) NOT NULL,
	`category` varchar(32) NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'not_configured',
	`credentials` json NOT NULL,
	`settings` json NOT NULL,
	`lastCheckedAt` timestamp,
	`lastError` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `integrations_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `int_org_prov_uq` ON `integrations` (`orgId`,`provider`);
--> statement-breakpoint
CREATE TABLE `inventoryMovements` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`catalogItemId` bigint unsigned NOT NULL,
	`delta` int NOT NULL,
	`reason` varchar(128) NOT NULL,
	`balanceAfter` int NOT NULL,
	`createdByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventoryMovements_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `inv_org_item_idx` ON `inventoryMovements` (`orgId`,`catalogItemId`);
--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`email` varchar(320),
	`phone` varchar(32),
	`displayName` varchar(255) NOT NULL,
	`jobRole` varchar(64) NOT NULL,
	`jobRoleLabel` varchar(128) NOT NULL,
	`permissions` json NOT NULL,
	`token` varchar(80) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'pending',
	`invitedByMemberId` bigint unsigned,
	`acceptedByUserId` bigint unsigned,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `invitations_id` PRIMARY KEY(`id`),
	CONSTRAINT `invitations_token_unique` UNIQUE(`token`)
)
--> statement-breakpoint
CREATE TABLE `loyaltyTransactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`customerId` bigint unsigned NOT NULL,
	`pointsDelta` int NOT NULL,
	`balanceAfter` int NOT NULL,
	`reason` varchar(255) NOT NULL,
	`createdByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `loyaltyTransactions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `lt_org_cust_idx` ON `loyaltyTransactions` (`orgId`,`customerId`);
--> statement-breakpoint
CREATE TABLE `memberAchievements` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`achievementId` bigint unsigned NOT NULL,
	`unlockedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `memberAchievements_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `ma_mem_ach_uq` ON `memberAchievements` (`memberId`,`achievementId`);
--> statement-breakpoint
CREATE INDEX `ma_org_mem_idx` ON `memberAchievements` (`orgId`,`memberId`);
--> statement-breakpoint
CREATE TABLE `memberMissions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`missionId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`currentValue` int NOT NULL DEFAULT 0,
	`status` varchar(24) NOT NULL DEFAULT 'in_progress',
	`claimedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `memberMissions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `mm_mis_mem_uq` ON `memberMissions` (`missionId`,`memberId`);
--> statement-breakpoint
CREATE INDEX `mm_org_mem_idx` ON `memberMissions` (`orgId`,`memberId`);
--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`userId` bigint unsigned,
	`displayName` varchar(255) NOT NULL,
	`email` varchar(320),
	`phone` varchar(32),
	`jobRole` varchar(64) NOT NULL DEFAULT 'member',
	`jobRoleLabel` varchar(128) NOT NULL DEFAULT 'عضو تیم',
	`permissions` json NOT NULL,
	`customRoleId` bigint unsigned,
	`branchId` bigint unsigned,
	`branchName` varchar(128),
	`teamName` varchar(128),
	`department` varchar(128),
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`xp` int NOT NULL DEFAULT 0,
	`coins` int NOT NULL DEFAULT 0,
	`level` int NOT NULL DEFAULT 1,
	`streak` int NOT NULL DEFAULT 0,
	`lastActiveDate` varchar(16),
	`avatarColor` varchar(16) DEFAULT '#6334EB',
	`prefs` json NOT NULL,
	`isDemoPersona` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `memberships_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `mem_org_user_idx` ON `memberships` (`orgId`,`userId`);
--> statement-breakpoint
CREATE INDEX `mem_org_email_idx` ON `memberships` (`orgId`,`email`);
--> statement-breakpoint
CREATE INDEX `mem_org_status_idx` ON `memberships` (`orgId`,`status`);
--> statement-breakpoint
CREATE TABLE `missions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`kind` varchar(24) NOT NULL DEFAULT 'daily',
	`metric` varchar(48) NOT NULL,
	`targetValue` int NOT NULL,
	`xpReward` int NOT NULL,
	`coinReward` int NOT NULL DEFAULT 0,
	`unitLabel` varchar(32) NOT NULL DEFAULT '',
	`status` varchar(24) NOT NULL DEFAULT 'active',
	`scopeMemberId` bigint unsigned,
	`teamName` varchar(128),
	`periodStart` timestamp NOT NULL,
	`periodEnd` timestamp NOT NULL,
	`createdByMemberId` bigint unsigned,
	`isAiGenerated` boolean NOT NULL DEFAULT false,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `missions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `mis_org_status_idx` ON `missions` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `mis_org_kind_idx` ON `missions` (`orgId`,`kind`);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`category` varchar(32) NOT NULL DEFAULT 'system',
	`title` varchar(255) NOT NULL,
	`body` text,
	`href` varchar(255),
	`isRead` boolean NOT NULL DEFAULT false,
	`readAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `notif_org_mem_read_idx` ON `notifications` (`orgId`,`memberId`,`isRead`);
--> statement-breakpoint
CREATE TABLE `onboardingDrafts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`userId` bigint unsigned NOT NULL,
	`currentStep` int NOT NULL DEFAULT 1,
	`data` json NOT NULL,
	`orgId` bigint unsigned,
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `onboardingDrafts_id` PRIMARY KEY(`id`),
	CONSTRAINT `onboardingDrafts_userId_unique` UNIQUE(`userId`)
)
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`orderNumber` varchar(32) NOT NULL,
	`kind` varchar(24) NOT NULL DEFAULT 'pos',
	`status` varchar(24) NOT NULL DEFAULT 'pending',
	`paymentStatus` varchar(24) NOT NULL DEFAULT 'unpaid',
	`customerId` bigint unsigned,
	`customerName` varchar(255) NOT NULL DEFAULT 'مشتری حضوری',
	`assignedToMemberId` bigint unsigned,
	`branchId` bigint unsigned,
	`tableLabel` varchar(64),
	`subtotal` bigint NOT NULL DEFAULT 0,
	`discount` bigint NOT NULL DEFAULT 0,
	`total` bigint NOT NULL DEFAULT 0,
	`costTotal` bigint NOT NULL DEFAULT 0,
	`notes` text,
	`items` json NOT NULL,
	`paidAt` timestamp,
	`completedAt` timestamp,
	`source` varchar(24) NOT NULL DEFAULT 'manual',
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `ord_org_status_idx` ON `orders` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `ord_org_created_idx` ON `orders` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `ord_org_cust_idx` ON `orders` (`orgId`,`customerId`);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`industry` varchar(64) NOT NULL,
	`templateVersion` int NOT NULL DEFAULT 1,
	`category` varchar(120),
	`size` varchar(32) DEFAULT 'small',
	`employeeCount` int NOT NULL DEFAULT 1,
	`branchesCount` int NOT NULL DEFAULT 1,
	`province` varchar(64),
	`city` varchar(64),
	`address` text,
	`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Tehran',
	`currency` varchar(8) NOT NULL DEFAULT 'IRT',
	`calendar` varchar(16) NOT NULL DEFAULT 'jalali',
	`locale` varchar(8) NOT NULL DEFAULT 'fa',
	`accentColor` varchar(16) NOT NULL DEFAULT '#6334EB',
	`enabledModules` json NOT NULL,
	`pipelineStages` json NOT NULL,
	`customFields` json NOT NULL,
	`customViews` json NOT NULL,
	`dashboardWidgets` json NOT NULL,
	`navOrder` json NOT NULL,
	`hiddenModules` json NOT NULL,
	`xpRulesEnabled` json NOT NULL,
	`xpRulesOverrides` json NOT NULL,
	`planId` bigint unsigned,
	`subscriptionStatus` varchar(24) NOT NULL DEFAULT 'trialing',
	`trialEndsAt` timestamp,
	`currentPeriodEnd` timestamp,
	`couponCode` varchar(40),
	`isDemo` boolean NOT NULL DEFAULT false,
	`demoKey` varchar(40),
	`isSampleAllowed` boolean NOT NULL DEFAULT true,
	`aiQuotaOverride` int,
	`settings` json NOT NULL,
	`suspendedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `organizations_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `organizations_demoKey_unique` UNIQUE(`demoKey`)
)
--> statement-breakpoint
CREATE INDEX `org_industry_idx` ON `organizations` (`industry`);
--> statement-breakpoint
CREATE INDEX `org_sub_status_idx` ON `organizations` (`subscriptionStatus`);
--> statement-breakpoint
CREATE TABLE `paymentTransactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`subscriptionId` bigint unsigned,
	`planId` bigint unsigned,
	`gateway` varchar(24) NOT NULL,
	`authority` varchar(80) NOT NULL,
	`refId` varchar(80),
	`amountToman` bigint NOT NULL,
	`status` varchar(24) NOT NULL,
	`description` varchar(255) NOT NULL,
	`invoiceNumber` varchar(40) NOT NULL,
	`callbackStatus` varchar(24),
	`verifiedAt` timestamp,
	`paidAt` timestamp,
	`rawResponse` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `paymentTransactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `paymentTransactions_authority_unique` UNIQUE(`authority`)
)
--> statement-breakpoint
CREATE INDEX `pay_org_created_idx` ON `paymentTransactions` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `pay_status_idx` ON `paymentTransactions` (`status`);
--> statement-breakpoint
CREATE TABLE `plans` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`nameFa` varchar(120) NOT NULL,
	`nameEn` varchar(120) NOT NULL,
	`tagline` varchar(255) NOT NULL DEFAULT '',
	`monthlyPrice` bigint NOT NULL DEFAULT 0,
	`yearlyPrice` bigint NOT NULL DEFAULT 0,
	`limits` json NOT NULL,
	`features` json NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `plans_code_unique` UNIQUE(`code`)
)
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`code` varchar(40) NOT NULL,
	`kind` varchar(40) NOT NULL,
	`title` varchar(255) NOT NULL,
	`customerId` bigint unsigned,
	`customerName` varchar(255),
	`ownerMemberId` bigint unsigned,
	`status` varchar(40) NOT NULL,
	`priority` varchar(16) NOT NULL DEFAULT 'medium',
	`budget` bigint NOT NULL DEFAULT 0,
	`cost` bigint NOT NULL DEFAULT 0,
	`progress` int NOT NULL DEFAULT 0,
	`startsAt` timestamp,
	`dueAt` timestamp,
	`completedAt` timestamp,
	`attrs` json NOT NULL,
	`tags` json NOT NULL,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `prj_org_status_idx` ON `projects` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `prj_org_kind_idx` ON `projects` (`orgId`,`kind`);
--> statement-breakpoint
CREATE TABLE `promotions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`code` varchar(48) NOT NULL,
	`kind` varchar(24) NOT NULL DEFAULT 'discount',
	`discountPercent` int NOT NULL DEFAULT 10,
	`discountAmount` bigint NOT NULL DEFAULT 0,
	`usedCount` int NOT NULL DEFAULT 0,
	`maxUses` int,
	`minOrderAmount` bigint NOT NULL DEFAULT 0,
	`startsAt` timestamp,
	`endsAt` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `promotions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `properties` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`code` varchar(32) NOT NULL,
	`title` varchar(255) NOT NULL,
	`propertyType` varchar(32) NOT NULL DEFAULT 'apartment',
	`transactionType` varchar(24) NOT NULL DEFAULT 'sale',
	`status` varchar(24) NOT NULL DEFAULT 'available',
	`city` varchar(64),
	`district` varchar(64),
	`address` text,
	`areaSqm` int NOT NULL DEFAULT 0,
	`rooms` int NOT NULL DEFAULT 0,
	`yearBuilt` int,
	`floor` int,
	`price` bigint NOT NULL DEFAULT 0,
	`deposit` bigint NOT NULL DEFAULT 0,
	`rent` bigint NOT NULL DEFAULT 0,
	`amenities` json NOT NULL,
	`features` json NOT NULL,
	`ownerCustomerId` bigint unsigned,
	`assignedAgentMemberId` bigint unsigned,
	`description` text,
	`views` int NOT NULL DEFAULT 0,
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `properties_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `prop_org_status_idx` ON `properties` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `prop_org_tx_idx` ON `properties` (`orgId`,`transactionType`);
--> statement-breakpoint
CREATE TABLE `pushSubscriptions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`endpoint` text NOT NULL,
	`keys` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `pushSubscriptions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `redemptions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`rewardId` bigint unsigned NOT NULL,
	`rewardTitle` varchar(255) NOT NULL,
	`costCoins` int NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'pending',
	`reviewedByMemberId` bigint unsigned,
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `redemptions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `red_org_status_idx` ON `redemptions` (`orgId`,`status`);
--> statement-breakpoint
CREATE TABLE `rewards` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`costCoins` int NOT NULL,
	`category` varchar(24) NOT NULL DEFAULT 'perk',
	`stock` int NOT NULL DEFAULT -1,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rewards_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `savedReports` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(255) NOT NULL,
	`reportType` varchar(48) NOT NULL,
	`filters` json NOT NULL,
	`createdByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `savedReports_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `shifts` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`branchName` varchar(128),
	`date` varchar(16) NOT NULL,
	`startTime` varchar(8) NOT NULL,
	`endTime` varchar(8) NOT NULL,
	`roleLabel` varchar(64),
	`status` varchar(20) NOT NULL DEFAULT 'scheduled',
	`notes` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shifts_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `shift_org_date_idx` ON `shifts` (`orgId`,`date`);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`planId` bigint unsigned NOT NULL,
	`status` varchar(24) NOT NULL,
	`billingCycle` varchar(16) NOT NULL DEFAULT 'monthly',
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`currentPeriodEnd` timestamp NOT NULL,
	`trialEndsAt` timestamp,
	`cancelledAt` timestamp,
	`couponCode` varchar(40),
	`discountPercent` int NOT NULL DEFAULT 0,
	`autoRenew` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `subscriptions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `sub_org_idx` ON `subscriptions` (`orgId`);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`contactName` varchar(128),
	`category` varchar(120),
	`leadTimeDays` int NOT NULL DEFAULT 3,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `supportTickets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned,
	`userId` bigint unsigned,
	`name` varchar(255) NOT NULL,
	`email` varchar(320),
	`subject` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`priority` varchar(16) NOT NULL DEFAULT 'normal',
	`status` varchar(24) NOT NULL DEFAULT 'open',
	`adminReply` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `supportTickets_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`status` varchar(24) NOT NULL DEFAULT 'todo',
	`priority` varchar(16) NOT NULL DEFAULT 'medium',
	`dueAt` timestamp,
	`assignedToMemberId` bigint unsigned,
	`createdByMemberId` bigint unsigned,
	`customerId` bigint unsigned,
	`relatedType` varchar(32),
	`relatedId` bigint unsigned,
	`source` varchar(24) NOT NULL DEFAULT 'manual',
	`xpReward` int NOT NULL DEFAULT 20,
	`completedAt` timestamp,
	`completedByMemberId` bigint unsigned,
	`idempotencyKey` varchar(128),
	`isSample` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `task_org_status_idx` ON `tasks` (`orgId`,`status`);
--> statement-breakpoint
CREATE INDEX `task_org_assignee_idx` ON `tasks` (`orgId`,`assignedToMemberId`,`status`);
--> statement-breakpoint
CREATE UNIQUE INDEX `task_org_idem_uq` ON `tasks` (`orgId`,`idempotencyKey`);
--> statement-breakpoint
CREATE TABLE `teamBattles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`metric` varchar(32) NOT NULL DEFAULT 'xp',
	`teamAName` varchar(128) NOT NULL,
	`teamBName` varchar(128) NOT NULL,
	`startsAt` timestamp NOT NULL,
	`endsAt` timestamp NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'active',
	`xpReward` int NOT NULL DEFAULT 300,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `teamBattles_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `teams` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`color` varchar(16) DEFAULT '#6334EB',
	`leadMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `teams_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `templateRegistry` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`templateKey` varchar(48) NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`status` varchar(24) NOT NULL DEFAULT 'published',
	`nameFa` varchar(128) NOT NULL,
	`nameEn` varchar(128) NOT NULL,
	`overrides` json NOT NULL,
	`updatedByUserId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `templateRegistry_id` PRIMARY KEY(`id`),
	CONSTRAINT `templateRegistry_templateKey_unique` UNIQUE(`templateKey`)
)
--> statement-breakpoint
CREATE TABLE `users` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`unionId` varchar(255) NOT NULL,
	`name` varchar(255),
	`email` varchar(320),
	`avatar` text,
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`passwordHash` varchar(255),
	`phone` varchar(32),
	`emailVerified` boolean NOT NULL DEFAULT false,
	`emailVerifyToken` varchar(128),
	`resetToken` varchar(128),
	`resetTokenExpiresAt` timestamp,
	`suspendedAt` timestamp,
	`twoFactorSecret` varchar(64),
	`twoFactorEnabled` boolean NOT NULL DEFAULT false,
	`preferredLocale` varchar(8) NOT NULL DEFAULT 'fa',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	`lastSignInAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_unionId_unique` UNIQUE(`unionId`)
)
--> statement-breakpoint
CREATE TABLE `webhookDeliveries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`webhookId` bigint unsigned NOT NULL,
	`eventType` varchar(48) NOT NULL,
	`statusCode` int,
	`success` boolean NOT NULL DEFAULT false,
	`responseText` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `webhookDeliveries_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `whd_org_idx` ON `webhookDeliveries` (`orgId`);
--> statement-breakpoint
CREATE TABLE `webhooks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`url` text NOT NULL,
	`events` json NOT NULL,
	`secret` varchar(80) NOT NULL,
	`isActive` boolean NOT NULL DEFAULT true,
	`lastStatus` int,
	`lastTriggeredAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `webhooks_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE TABLE `workflowRuns` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`workflowId` bigint unsigned NOT NULL,
	`workflowName` varchar(255) NOT NULL,
	`triggerEventId` varchar(180) NOT NULL,
	`triggerType` varchar(48) NOT NULL,
	`status` varchar(24) NOT NULL,
	`stepsLog` json NOT NULL,
	`stateSnapshot` json NOT NULL,
	`error` text,
	`durationMs` int NOT NULL DEFAULT 0,
	`isTest` boolean NOT NULL DEFAULT false,
	`triggeredByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `workflowRuns_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `wfrun_wf_trig_uq` ON `workflowRuns` (`workflowId`,`triggerEventId`);
--> statement-breakpoint
CREATE INDEX `wfrun_org_created_idx` ON `workflowRuns` (`orgId`,`createdAt`);
--> statement-breakpoint
CREATE TABLE `workflows` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`isActive` boolean NOT NULL DEFAULT false,
	`triggerType` varchar(48) NOT NULL,
	`nodes` json NOT NULL,
	`edges` json NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`runCount` int NOT NULL DEFAULT 0,
	`lastRunAt` timestamp,
	`createdByMemberId` bigint unsigned,
	`isTemplateInstalled` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `workflows_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE INDEX `wf_org_active_idx` ON `workflows` (`orgId`,`isActive`);
--> statement-breakpoint
CREATE TABLE `xpRules` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`ruleKey` varchar(64) NOT NULL,
	`label` varchar(255) NOT NULL,
	`metric` varchar(48) NOT NULL,
	`xpAmount` int NOT NULL,
	`coinAmount` int NOT NULL DEFAULT 0,
	`dailyCap` int NOT NULL DEFAULT 5,
	`isEnabled` boolean NOT NULL DEFAULT true,
	`requiresApproval` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `xpRules_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `xprule_org_key_uq` ON `xpRules` (`orgId`,`ruleKey`);
--> statement-breakpoint
CREATE TABLE `xpTransactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`orgId` bigint unsigned NOT NULL,
	`memberId` bigint unsigned NOT NULL,
	`eventKey` varchar(160) NOT NULL,
	`sourceType` varchar(32) NOT NULL,
	`sourceId` varchar(64),
	`ruleKey` varchar(64),
	`xpDelta` int NOT NULL,
	`coinsDelta` int NOT NULL DEFAULT 0,
	`reason` varchar(255) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'applied',
	`requestedByMemberId` bigint unsigned,
	`reviewedByMemberId` bigint unsigned,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `xpTransactions_id` PRIMARY KEY(`id`)
)
--> statement-breakpoint
CREATE UNIQUE INDEX `xp_org_event_uq` ON `xpTransactions` (`orgId`,`eventKey`);
--> statement-breakpoint
CREATE INDEX `xp_org_member_idx` ON `xpTransactions` (`orgId`,`memberId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `xp_org_created_idx` ON `xpTransactions` (`orgId`,`createdAt`);
