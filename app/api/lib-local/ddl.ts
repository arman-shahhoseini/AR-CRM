// AUTO-GENERATED from db/schema.ts via scripts/gen-ddl.mts — idempotent bootstrap
export const TABLE_DDL: string[] = [
  "CREATE TABLE IF NOT EXISTS `achievements` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `key` varchar(64) NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `description` text NULL,\n  `icon` varchar(40) NOT NULL DEFAULT 'award',\n  `category` varchar(32) NOT NULL DEFAULT 'sales',\n  `xpReward` int NOT NULL DEFAULT 100,\n  `coinReward` int NOT NULL DEFAULT 0,\n  `conditionType` varchar(48) NOT NULL,\n  `conditionThreshold` int NOT NULL,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `ach_org_key_uq` (`orgId`, `key`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `activities` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `customerId` bigint unsigned NULL,\n  `dealId` bigint unsigned NULL,\n  `type` varchar(24) NOT NULL DEFAULT 'note',\n  `title` varchar(255) NOT NULL,\n  `body` text NULL,\n  `outcome` varchar(64) NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdByName` varchar(255) NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `act_org_cust_idx` (`orgId`, `customerId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `aiBriefs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `dateKey` varchar(16) NOT NULL,\n  `content` json NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `aib_mem_date_uq` (`memberId`, `dateKey`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `aiConversations` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `aic_org_mem_idx` (`orgId`, `memberId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `aiMessages` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `conversationId` bigint unsigned NOT NULL,\n  `role` varchar(16) NOT NULL,\n  `content` text NOT NULL,\n  `proposedActions` json NOT NULL,\n  `model` varchar(64) NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `aimsg_conv_idx` (`conversationId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `aiUsageLogs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NULL,\n  `feature` varchar(40) NOT NULL,\n  `model` varchar(64) NULL,\n  `inputTokens` int NOT NULL DEFAULT 0,\n  `outputTokens` int NOT NULL DEFAULT 0,\n  `latencyMs` int NOT NULL DEFAULT 0,\n  `status` varchar(24) NOT NULL,\n  `errorType` varchar(64) NULL,\n  `isPublicDemo` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `aiu_org_created_idx` (`orgId`, `createdAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `apiKeys` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(128) NOT NULL,\n  `prefix` varchar(24) NOT NULL,\n  `keyHash` varchar(128) NOT NULL,\n  `scopes` json NOT NULL,\n  `lastUsedAt` timestamp NULL,\n  `revokedAt` timestamp NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `apikey_org_idx` (`orgId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `auditLogs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NULL,\n  `actorUserId` bigint unsigned NULL,\n  `actorMemberId` bigint unsigned NULL,\n  `actorName` varchar(255) NULL,\n  `action` varchar(80) NOT NULL,\n  `entityType` varchar(48) NULL,\n  `entityId` varchar(64) NULL,\n  `summary` text NULL,\n  `metadata` json NULL,\n  `ip` varchar(64) NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `audit_org_created_idx` (`orgId`, `createdAt`),\n  INDEX `audit_action_idx` (`action`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `blogPosts` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `slug` varchar(160) NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `excerpt` text NOT NULL,\n  `content` text NOT NULL,\n  `category` varchar(80) NOT NULL,\n  `tags` json NOT NULL,\n  `coverAccent` varchar(16) NOT NULL DEFAULT '#6334EB',\n  `authorName` varchar(120) NOT NULL DEFAULT 'تیم پارامیس',\n  `seoTitle` varchar(255) NULL,\n  `seoDescription` text NULL,\n  `status` varchar(20) NOT NULL DEFAULT 'draft',\n  `publishedAt` timestamp NULL,\n  `readingMinutes` int NOT NULL DEFAULT 5,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `blog_status_idx` (`status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `bookings` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'appointment',\n  `customerId` bigint unsigned NULL,\n  `customerName` varchar(255) NOT NULL,\n  `customerPhone` varchar(32) NULL,\n  `staffMemberId` bigint unsigned NULL,\n  `propertyId` bigint unsigned NULL,\n  `catalogItemId` bigint unsigned NULL,\n  `resourceLabel` varchar(64) NULL,\n  `scheduledAt` timestamp NOT NULL,\n  `endAt` timestamp NOT NULL,\n  `durationMinutes` int NOT NULL DEFAULT 60,\n  `partySize` int NOT NULL DEFAULT 1,\n  `status` varchar(24) NOT NULL DEFAULT 'scheduled',\n  `notes` text NULL,\n  `amount` bigint NOT NULL DEFAULT 0,\n  `paymentStatus` varchar(20) NOT NULL DEFAULT 'unpaid',\n  `paidAt` timestamp NULL,\n  `paymentMethod` varchar(32) NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `bk_org_sched_idx` (`orgId`, `scheduledAt`),\n  INDEX `bk_org_staff_idx` (`orgId`, `staffMemberId`, `scheduledAt`),\n  INDEX `bk_org_status_idx` (`orgId`, `status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `branches` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(128) NOT NULL,\n  `city` varchar(64) NULL,\n  `address` text NULL,\n  `phone` varchar(32) NULL,\n  `managerName` varchar(128) NULL,\n  `isMain` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `businessEvents` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `eventKey` varchar(180) NOT NULL,\n  `eventType` varchar(48) NOT NULL,\n  `memberId` bigint unsigned NULL,\n  `value` bigint NOT NULL DEFAULT 0,\n  `payload` json NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `bevent_org_key_uq` (`orgId`, `eventKey`),\n  INDEX `bevent_org_type_idx` (`orgId`, `eventType`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `catalogItems` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `sku` varchar(64) NULL,\n  `name` varchar(255) NOT NULL,\n  `category` varchar(120) NOT NULL DEFAULT 'عمومی',\n  `kind` varchar(24) NOT NULL DEFAULT 'product',\n  `price` bigint NOT NULL DEFAULT 0,\n  `cost` bigint NULL,\n  `durationMinutes` int NULL,\n  `stockQty` int NULL,\n  `reorderPoint` int NULL,\n  `supplierId` bigint unsigned NULL,\n  `unit` varchar(24) NOT NULL DEFAULT 'عدد',\n  `isAvailable` boolean NOT NULL DEFAULT 1,\n  `popularity` int NOT NULL DEFAULT 0,\n  `variants` json NOT NULL,\n  `addons` json NOT NULL,\n  `customData` json NOT NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `cat_org_cat_idx` (`orgId`, `category`),\n  INDEX `cat_org_kind_idx` (`orgId`, `kind`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `cmsPages` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `pageKey` varchar(120) NOT NULL,\n  `seoTitle` varchar(255) NULL,\n  `seoDescription` text NULL,\n  `heroTitle` varchar(255) NULL,\n  `heroSubtitle` text NULL,\n  `extra` json NOT NULL,\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `communicationLogs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `channel` varchar(24) NOT NULL,\n  `recipient` varchar(120) NOT NULL,\n  `message` text NOT NULL,\n  `provider` varchar(32) NOT NULL,\n  `status` varchar(24) NOT NULL,\n  `externalId` varchar(80) NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `comm_org_created_idx` (`orgId`, `createdAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `contactMessages` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `phone` varchar(32) NOT NULL,\n  `email` varchar(320) NULL,\n  `businessName` varchar(255) NULL,\n  `industry` varchar(64) NULL,\n  `message` text NOT NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'contact',\n  `status` varchar(24) NOT NULL DEFAULT 'new',\n  `adminNote` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `contracts` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `contractNumber` varchar(40) NOT NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'service',\n  `title` varchar(255) NOT NULL,\n  `customerId` bigint unsigned NULL,\n  `propertyId` bigint unsigned NULL,\n  `dealId` bigint unsigned NULL,\n  `agentMemberId` bigint unsigned NULL,\n  `value` bigint NOT NULL DEFAULT 0,\n  `commissionRate` int NOT NULL DEFAULT 0,\n  `commissionAmount` bigint NOT NULL DEFAULT 0,\n  `status` varchar(24) NOT NULL DEFAULT 'draft',\n  `startsAt` timestamp NULL,\n  `endsAt` timestamp NULL,\n  `signedAt` timestamp NULL,\n  `notes` text NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `con_org_status_idx` (`orgId`, `status`),\n  INDEX `con_org_ends_idx` (`orgId`, `endsAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `coupons` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `code` varchar(40) NOT NULL,\n  `percentOff` int NOT NULL,\n  `maxUses` int NOT NULL DEFAULT 100,\n  `usedCount` int NOT NULL DEFAULT 0,\n  `validUntil` timestamp NULL,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `customRoles` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(128) NOT NULL,\n  `permissions` json NOT NULL,\n  `isSystem` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `customers` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `code` varchar(32) NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `phone` varchar(32) NOT NULL,\n  `email` varchar(320) NULL,\n  `company` varchar(255) NULL,\n  `city` varchar(64) NULL,\n  `province` varchar(64) NULL,\n  `address` text NULL,\n  `segment` varchar(24) NOT NULL DEFAULT 'new',\n  `source` varchar(64) NULL DEFAULT 'مستقیم',\n  `tags` json NOT NULL,\n  `notes` text NULL,\n  `loyaltyPoints` int NOT NULL DEFAULT 0,\n  `totalSpend` bigint NOT NULL DEFAULT 0,\n  `visitCount` int NOT NULL DEFAULT 0,\n  `lastVisitAt` timestamp NULL,\n  `nextFollowUpAt` timestamp NULL,\n  `assignedToMemberId` bigint unsigned NULL,\n  `customData` json NOT NULL,\n  `aiScore` int NOT NULL DEFAULT 50,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `deletedAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `cust_org_seg_idx` (`orgId`, `segment`),\n  INDEX `cust_org_phone_idx` (`orgId`, `phone`),\n  INDEX `cust_org_del_idx` (`orgId`, `deletedAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `deals` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `customerId` bigint unsigned NULL,\n  `value` bigint NOT NULL DEFAULT 0,\n  `stage` varchar(48) NOT NULL,\n  `probability` int NOT NULL DEFAULT 20,\n  `expectedCloseAt` timestamp NULL,\n  `closedAt` timestamp NULL,\n  `lostReason` text NULL,\n  `assignedToMemberId` bigint unsigned NULL,\n  `source` varchar(64) NULL DEFAULT 'ورودی وب‌سایت',\n  `notes` text NULL,\n  `commissionAmount` bigint NOT NULL DEFAULT 0,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `deals_org_stage_idx` (`orgId`, `stage`),\n  INDEX `deals_org_cust_idx` (`orgId`, `customerId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `faqs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `question` text NOT NULL,\n  `answer` text NOT NULL,\n  `category` varchar(80) NOT NULL DEFAULT 'عمومی',\n  `sortOrder` int NOT NULL DEFAULT 0,\n  `isPublished` boolean NOT NULL DEFAULT 1,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `feedback` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `customerId` bigint unsigned NULL,\n  `customerName` varchar(255) NOT NULL,\n  `rating` int NOT NULL,\n  `channel` varchar(24) NOT NULL DEFAULT 'in_person',\n  `comment` text NULL,\n  `response` text NULL,\n  `status` varchar(24) NOT NULL DEFAULT 'new',\n  `relatedType` varchar(24) NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `fb_org_status_idx` (`orgId`, `status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `files` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `key` varchar(512) NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `size` int NOT NULL,\n  `contentType` varchar(120) NOT NULL,\n  `taskId` bigint unsigned NULL,\n  `customerId` bigint unsigned NULL,\n  `projectId` bigint unsigned NULL,\n  `uploadedByMemberId` bigint unsigned NULL,\n  `uploadedByUserId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `files_key_uq` (`key`),\n  INDEX `files_org_task_idx` (`orgId`, `taskId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `financeTransactions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `branchId` bigint unsigned NULL,\n  `type` varchar(16) NOT NULL DEFAULT 'income',\n  `category` varchar(80) NOT NULL DEFAULT 'عمومی',\n  `title` varchar(255) NOT NULL,\n  `amount` bigint NOT NULL,\n  `paymentMethod` varchar(32) NOT NULL DEFAULT 'cash',\n  `status` varchar(20) NOT NULL DEFAULT 'paid',\n  `invoiceNumber` varchar(64) NULL,\n  `customerId` bigint unsigned NULL,\n  `originType` varchar(32) NOT NULL DEFAULT 'manual',\n  `originId` bigint unsigned NULL,\n  `notes` text NULL,\n  `occurredAt` timestamp NOT NULL DEFAULT (now()),\n  `createdByMemberId` bigint unsigned NULL,\n  `idempotencyKey` varchar(128) NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `fin_org_idem_uq` (`orgId`, `idempotencyKey`),\n  INDEX `fin_org_type_date_idx` (`orgId`, `type`, `status`, `occurredAt`),\n  INDEX `fin_org_origin_idx` (`orgId`, `originType`, `originId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `integrationLogs` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `provider` varchar(48) NOT NULL,\n  `action` varchar(64) NOT NULL,\n  `status` varchar(24) NOT NULL,\n  `requestSummary` text NULL,\n  `responseSummary` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `ilog_org_created_idx` (`orgId`, `createdAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `integrations` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `provider` varchar(48) NOT NULL,\n  `category` varchar(32) NOT NULL,\n  `status` varchar(24) NOT NULL DEFAULT 'not_configured',\n  `credentials` json NOT NULL,\n  `settings` json NOT NULL,\n  `lastCheckedAt` timestamp NULL,\n  `lastError` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `int_org_prov_uq` (`orgId`, `provider`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `inventoryMovements` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `catalogItemId` bigint unsigned NOT NULL,\n  `delta` int NOT NULL,\n  `reason` varchar(128) NOT NULL,\n  `balanceAfter` int NOT NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `inv_org_item_idx` (`orgId`, `catalogItemId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `invitations` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `email` varchar(320) NULL,\n  `phone` varchar(32) NULL,\n  `displayName` varchar(255) NOT NULL,\n  `jobRole` varchar(64) NOT NULL,\n  `jobRoleLabel` varchar(128) NOT NULL,\n  `permissions` json NOT NULL,\n  `token` varchar(80) NOT NULL,\n  `status` varchar(20) NOT NULL DEFAULT 'pending',\n  `invitedByMemberId` bigint unsigned NULL,\n  `acceptedByUserId` bigint unsigned NULL,\n  `expiresAt` timestamp NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `loyaltyTransactions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `customerId` bigint unsigned NOT NULL,\n  `pointsDelta` int NOT NULL,\n  `balanceAfter` int NOT NULL,\n  `reason` varchar(255) NOT NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `lt_org_cust_idx` (`orgId`, `customerId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `memberAchievements` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `achievementId` bigint unsigned NOT NULL,\n  `unlockedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `ma_mem_ach_uq` (`memberId`, `achievementId`),\n  INDEX `ma_org_mem_idx` (`orgId`, `memberId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `memberMissions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `missionId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `currentValue` int NOT NULL DEFAULT 0,\n  `status` varchar(24) NOT NULL DEFAULT 'in_progress',\n  `claimedAt` timestamp NULL,\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `mm_mis_mem_uq` (`missionId`, `memberId`),\n  INDEX `mm_org_mem_idx` (`orgId`, `memberId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `memberships` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `userId` bigint unsigned NULL,\n  `displayName` varchar(255) NOT NULL,\n  `email` varchar(320) NULL,\n  `phone` varchar(32) NULL,\n  `jobRole` varchar(64) NOT NULL DEFAULT 'member',\n  `jobRoleLabel` varchar(128) NOT NULL DEFAULT 'عضو تیم',\n  `permissions` json NOT NULL,\n  `customRoleId` bigint unsigned NULL,\n  `branchId` bigint unsigned NULL,\n  `branchName` varchar(128) NULL,\n  `teamName` varchar(128) NULL,\n  `department` varchar(128) NULL,\n  `status` varchar(20) NOT NULL DEFAULT 'active',\n  `xp` int NOT NULL DEFAULT 0,\n  `coins` int NOT NULL DEFAULT 0,\n  `level` int NOT NULL DEFAULT 1,\n  `streak` int NOT NULL DEFAULT 0,\n  `lastActiveDate` varchar(16) NULL,\n  `avatarColor` varchar(16) NULL DEFAULT '#6334EB',\n  `prefs` json NOT NULL,\n  `isDemoPersona` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `mem_org_user_idx` (`orgId`, `userId`),\n  INDEX `mem_org_email_idx` (`orgId`, `email`),\n  INDEX `mem_org_status_idx` (`orgId`, `status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `missions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `description` text NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'daily',\n  `metric` varchar(48) NOT NULL,\n  `targetValue` int NOT NULL,\n  `xpReward` int NOT NULL,\n  `coinReward` int NOT NULL DEFAULT 0,\n  `unitLabel` varchar(32) NOT NULL DEFAULT '',\n  `status` varchar(24) NOT NULL DEFAULT 'active',\n  `scopeMemberId` bigint unsigned NULL,\n  `teamName` varchar(128) NULL,\n  `periodStart` timestamp NOT NULL,\n  `periodEnd` timestamp NOT NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `isAiGenerated` boolean NOT NULL DEFAULT 0,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `mis_org_status_idx` (`orgId`, `status`),\n  INDEX `mis_org_kind_idx` (`orgId`, `kind`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `notifications` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `category` varchar(32) NOT NULL DEFAULT 'system',\n  `title` varchar(255) NOT NULL,\n  `body` text NULL,\n  `href` varchar(255) NULL,\n  `isRead` boolean NOT NULL DEFAULT 0,\n  `readAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `notif_org_mem_read_idx` (`orgId`, `memberId`, `isRead`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `onboardingDrafts` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `userId` bigint unsigned NOT NULL,\n  `currentStep` int NOT NULL DEFAULT 1,\n  `data` json NOT NULL,\n  `orgId` bigint unsigned NULL,\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `orders` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `orderNumber` varchar(32) NOT NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'pos',\n  `status` varchar(24) NOT NULL DEFAULT 'pending',\n  `paymentStatus` varchar(24) NOT NULL DEFAULT 'unpaid',\n  `customerId` bigint unsigned NULL,\n  `customerName` varchar(255) NOT NULL DEFAULT 'مشتری حضوری',\n  `assignedToMemberId` bigint unsigned NULL,\n  `branchId` bigint unsigned NULL,\n  `tableLabel` varchar(64) NULL,\n  `subtotal` bigint NOT NULL DEFAULT 0,\n  `discount` bigint NOT NULL DEFAULT 0,\n  `total` bigint NOT NULL DEFAULT 0,\n  `costTotal` bigint NOT NULL DEFAULT 0,\n  `notes` text NULL,\n  `items` json NOT NULL,\n  `paidAt` timestamp NULL,\n  `completedAt` timestamp NULL,\n  `source` varchar(24) NOT NULL DEFAULT 'manual',\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `ord_org_status_idx` (`orgId`, `status`),\n  INDEX `ord_org_created_idx` (`orgId`, `createdAt`),\n  INDEX `ord_org_cust_idx` (`orgId`, `customerId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `organizations` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `slug` varchar(120) NOT NULL,\n  `industry` varchar(64) NOT NULL,\n  `templateVersion` int NOT NULL DEFAULT 1,\n  `category` varchar(120) NULL,\n  `size` varchar(32) NULL DEFAULT 'small',\n  `employeeCount` int NOT NULL DEFAULT 1,\n  `branchesCount` int NOT NULL DEFAULT 1,\n  `province` varchar(64) NULL,\n  `city` varchar(64) NULL,\n  `address` text NULL,\n  `timezone` varchar(64) NOT NULL DEFAULT 'Asia/Tehran',\n  `currency` varchar(8) NOT NULL DEFAULT 'IRT',\n  `calendar` varchar(16) NOT NULL DEFAULT 'jalali',\n  `locale` varchar(8) NOT NULL DEFAULT 'fa',\n  `accentColor` varchar(16) NOT NULL DEFAULT '#6334EB',\n  `enabledModules` json NOT NULL,\n  `pipelineStages` json NOT NULL,\n  `customFields` json NOT NULL,\n  `customViews` json NOT NULL,\n  `dashboardWidgets` json NOT NULL,\n  `navOrder` json NOT NULL,\n  `hiddenModules` json NOT NULL,\n  `xpRulesEnabled` json NOT NULL,\n  `xpRulesOverrides` json NOT NULL,\n  `planId` bigint unsigned NULL,\n  `subscriptionStatus` varchar(24) NOT NULL DEFAULT 'trialing',\n  `trialEndsAt` timestamp NULL,\n  `currentPeriodEnd` timestamp NULL,\n  `couponCode` varchar(40) NULL,\n  `isDemo` boolean NOT NULL DEFAULT 0,\n  `demoKey` varchar(40) NULL,\n  `isSampleAllowed` boolean NOT NULL DEFAULT 1,\n  `aiQuotaOverride` int NULL,\n  `settings` json NOT NULL,\n  `suspendedAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `org_industry_idx` (`industry`),\n  INDEX `org_sub_status_idx` (`subscriptionStatus`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `paymentTransactions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `subscriptionId` bigint unsigned NULL,\n  `planId` bigint unsigned NULL,\n  `gateway` varchar(24) NOT NULL,\n  `authority` varchar(80) NOT NULL,\n  `refId` varchar(80) NULL,\n  `amountToman` bigint NOT NULL,\n  `status` varchar(24) NOT NULL,\n  `description` varchar(255) NOT NULL,\n  `invoiceNumber` varchar(40) NOT NULL,\n  `callbackStatus` varchar(24) NULL,\n  `verifiedAt` timestamp NULL,\n  `paidAt` timestamp NULL,\n  `rawResponse` json NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `pay_org_created_idx` (`orgId`, `createdAt`),\n  INDEX `pay_status_idx` (`status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `plans` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `code` varchar(40) NOT NULL,\n  `nameFa` varchar(120) NOT NULL,\n  `nameEn` varchar(120) NOT NULL,\n  `tagline` varchar(255) NOT NULL DEFAULT '',\n  `monthlyPrice` bigint NOT NULL DEFAULT 0,\n  `yearlyPrice` bigint NOT NULL DEFAULT 0,\n  `limits` json NOT NULL,\n  `features` json NOT NULL,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  `sortOrder` int NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `projects` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `code` varchar(40) NOT NULL,\n  `kind` varchar(40) NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `customerId` bigint unsigned NULL,\n  `customerName` varchar(255) NULL,\n  `ownerMemberId` bigint unsigned NULL,\n  `status` varchar(40) NOT NULL,\n  `priority` varchar(16) NOT NULL DEFAULT 'medium',\n  `budget` bigint NOT NULL DEFAULT 0,\n  `cost` bigint NOT NULL DEFAULT 0,\n  `progress` int NOT NULL DEFAULT 0,\n  `startsAt` timestamp NULL,\n  `dueAt` timestamp NULL,\n  `completedAt` timestamp NULL,\n  `attrs` json NOT NULL,\n  `tags` json NOT NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `prj_org_status_idx` (`orgId`, `status`),\n  INDEX `prj_org_kind_idx` (`orgId`, `kind`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `promotions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `code` varchar(48) NOT NULL,\n  `kind` varchar(24) NOT NULL DEFAULT 'discount',\n  `discountPercent` int NOT NULL DEFAULT 10,\n  `discountAmount` bigint NOT NULL DEFAULT 0,\n  `usedCount` int NOT NULL DEFAULT 0,\n  `maxUses` int NULL,\n  `minOrderAmount` bigint NOT NULL DEFAULT 0,\n  `startsAt` timestamp NULL,\n  `endsAt` timestamp NULL,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `properties` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `code` varchar(32) NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `propertyType` varchar(32) NOT NULL DEFAULT 'apartment',\n  `transactionType` varchar(24) NOT NULL DEFAULT 'sale',\n  `status` varchar(24) NOT NULL DEFAULT 'available',\n  `city` varchar(64) NULL,\n  `district` varchar(64) NULL,\n  `address` text NULL,\n  `areaSqm` int NOT NULL DEFAULT 0,\n  `rooms` int NOT NULL DEFAULT 0,\n  `yearBuilt` int NULL,\n  `floor` int NULL,\n  `price` bigint NOT NULL DEFAULT 0,\n  `deposit` bigint NOT NULL DEFAULT 0,\n  `rent` bigint NOT NULL DEFAULT 0,\n  `amenities` json NOT NULL,\n  `features` json NOT NULL,\n  `ownerCustomerId` bigint unsigned NULL,\n  `assignedAgentMemberId` bigint unsigned NULL,\n  `description` text NULL,\n  `views` int NOT NULL DEFAULT 0,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `prop_org_status_idx` (`orgId`, `status`),\n  INDEX `prop_org_tx_idx` (`orgId`, `transactionType`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `pushSubscriptions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `endpoint` text NOT NULL,\n  `keys` json NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `redemptions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `rewardId` bigint unsigned NOT NULL,\n  `rewardTitle` varchar(255) NOT NULL,\n  `costCoins` int NOT NULL,\n  `status` varchar(24) NOT NULL DEFAULT 'pending',\n  `reviewedByMemberId` bigint unsigned NULL,\n  `reviewedAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `red_org_status_idx` (`orgId`, `status`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `rewards` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `description` text NULL,\n  `costCoins` int NOT NULL,\n  `category` varchar(24) NOT NULL DEFAULT 'perk',\n  `stock` int NOT NULL DEFAULT -1,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `savedReports` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `reportType` varchar(48) NOT NULL,\n  `filters` json NOT NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `shifts` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `branchName` varchar(128) NULL,\n  `date` varchar(16) NOT NULL,\n  `startTime` varchar(8) NOT NULL,\n  `endTime` varchar(8) NOT NULL,\n  `roleLabel` varchar(64) NULL,\n  `status` varchar(20) NOT NULL DEFAULT 'scheduled',\n  `notes` varchar(255) NULL,\n  `checkInAt` timestamp NULL,\n  `checkOutAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `shift_org_date_idx` (`orgId`, `date`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `subscriptions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `planId` bigint unsigned NOT NULL,\n  `status` varchar(24) NOT NULL,\n  `billingCycle` varchar(16) NOT NULL DEFAULT 'monthly',\n  `startedAt` timestamp NOT NULL DEFAULT (now()),\n  `currentPeriodEnd` timestamp NOT NULL,\n  `trialEndsAt` timestamp NULL,\n  `cancelledAt` timestamp NULL,\n  `couponCode` varchar(40) NULL,\n  `discountPercent` int NOT NULL DEFAULT 0,\n  `autoRenew` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `sub_org_idx` (`orgId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `suppliers` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `phone` varchar(32) NOT NULL,\n  `contactName` varchar(128) NULL,\n  `category` varchar(120) NULL,\n  `leadTimeDays` int NOT NULL DEFAULT 3,\n  `notes` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `supportTickets` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NULL,\n  `userId` bigint unsigned NULL,\n  `name` varchar(255) NOT NULL,\n  `email` varchar(320) NULL,\n  `subject` varchar(255) NOT NULL,\n  `body` text NOT NULL,\n  `priority` varchar(16) NOT NULL DEFAULT 'normal',\n  `status` varchar(24) NOT NULL DEFAULT 'open',\n  `adminReply` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `taskComments` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `taskId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NULL,\n  `authorName` varchar(255) NOT NULL,\n  `body` text NOT NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `task_comment_org_task_idx` (`orgId`, `taskId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `tasks` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `description` text NULL,\n  `status` varchar(24) NOT NULL DEFAULT 'todo',\n  `priority` varchar(16) NOT NULL DEFAULT 'medium',\n  `dueAt` timestamp NULL,\n  `assignedToMemberId` bigint unsigned NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `customerId` bigint unsigned NULL,\n  `relatedType` varchar(32) NULL,\n  `relatedId` bigint unsigned NULL,\n  `source` varchar(24) NOT NULL DEFAULT 'manual',\n  `xpReward` int NOT NULL DEFAULT 20,\n  `completedAt` timestamp NULL,\n  `completedByMemberId` bigint unsigned NULL,\n  `idempotencyKey` varchar(128) NULL,\n  `isSample` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `task_org_status_idx` (`orgId`, `status`),\n  INDEX `task_org_assignee_idx` (`orgId`, `assignedToMemberId`, `status`),\n  UNIQUE INDEX `task_org_idem_uq` (`orgId`, `idempotencyKey`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `teamBattles` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `title` varchar(255) NOT NULL,\n  `metric` varchar(32) NOT NULL DEFAULT 'xp',\n  `teamAName` varchar(128) NOT NULL,\n  `teamBName` varchar(128) NOT NULL,\n  `startsAt` timestamp NOT NULL,\n  `endsAt` timestamp NOT NULL,\n  `status` varchar(24) NOT NULL DEFAULT 'active',\n  `xpReward` int NOT NULL DEFAULT 300,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `teams` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(128) NOT NULL,\n  `color` varchar(16) NULL DEFAULT '#6334EB',\n  `leadMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `templateRegistry` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `templateKey` varchar(48) NOT NULL,\n  `version` int NOT NULL DEFAULT 1,\n  `status` varchar(24) NOT NULL DEFAULT 'published',\n  `nameFa` varchar(128) NOT NULL,\n  `nameEn` varchar(128) NOT NULL,\n  `overrides` json NOT NULL,\n  `updatedByUserId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `users` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `unionId` varchar(255) NOT NULL,\n  `name` varchar(255) NULL,\n  `email` varchar(320) NULL,\n  `avatar` text NULL,\n  `role` enum('user','admin') NOT NULL DEFAULT 'user',\n  `passwordHash` varchar(255) NULL,\n  `phone` varchar(32) NULL,\n  `emailVerified` boolean NOT NULL DEFAULT 0,\n  `emailVerifyToken` varchar(128) NULL,\n  `resetToken` varchar(128) NULL,\n  `resetTokenExpiresAt` timestamp NULL,\n  `suspendedAt` timestamp NULL,\n  `twoFactorSecret` varchar(64) NULL,\n  `twoFactorEnabled` boolean NOT NULL DEFAULT 0,\n  `preferredLocale` varchar(8) NOT NULL DEFAULT 'fa',\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  `lastSignInAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `webhookDeliveries` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `webhookId` bigint unsigned NOT NULL,\n  `eventType` varchar(48) NOT NULL,\n  `statusCode` int NULL,\n  `success` boolean NOT NULL DEFAULT 0,\n  `responseText` text NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `whd_org_idx` (`orgId`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `webhooks` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `url` text NOT NULL,\n  `events` json NOT NULL,\n  `secret` varchar(80) NOT NULL,\n  `isActive` boolean NOT NULL DEFAULT 1,\n  `lastStatus` int NULL,\n  `lastTriggeredAt` timestamp NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `workflowRuns` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `workflowId` bigint unsigned NOT NULL,\n  `workflowName` varchar(255) NOT NULL,\n  `triggerEventId` varchar(180) NOT NULL,\n  `triggerType` varchar(48) NOT NULL,\n  `status` varchar(24) NOT NULL,\n  `stepsLog` json NOT NULL,\n  `stateSnapshot` json NOT NULL,\n  `error` text NULL,\n  `durationMs` int NOT NULL DEFAULT 0,\n  `isTest` boolean NOT NULL DEFAULT 0,\n  `triggeredByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `wfrun_wf_trig_uq` (`workflowId`, `triggerEventId`),\n  INDEX `wfrun_org_created_idx` (`orgId`, `createdAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `workflows` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `name` varchar(255) NOT NULL,\n  `description` text NULL,\n  `isActive` boolean NOT NULL DEFAULT 0,\n  `triggerType` varchar(48) NOT NULL,\n  `nodes` json NOT NULL,\n  `edges` json NOT NULL,\n  `version` int NOT NULL DEFAULT 1,\n  `runCount` int NOT NULL DEFAULT 0,\n  `lastRunAt` timestamp NULL,\n  `createdByMemberId` bigint unsigned NULL,\n  `isTemplateInstalled` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  INDEX `wf_org_active_idx` (`orgId`, `isActive`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `xpRules` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `ruleKey` varchar(64) NOT NULL,\n  `label` varchar(255) NOT NULL,\n  `metric` varchar(48) NOT NULL,\n  `xpAmount` int NOT NULL,\n  `coinAmount` int NOT NULL DEFAULT 0,\n  `dailyCap` int NOT NULL DEFAULT 5,\n  `isEnabled` boolean NOT NULL DEFAULT 1,\n  `requiresApproval` boolean NOT NULL DEFAULT 0,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  `updatedAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `xprule_org_key_uq` (`orgId`, `ruleKey`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
  "CREATE TABLE IF NOT EXISTS `xpTransactions` (\n  `id` bigint unsigned AUTO_INCREMENT NOT NULL,\n  `orgId` bigint unsigned NOT NULL,\n  `memberId` bigint unsigned NOT NULL,\n  `eventKey` varchar(160) NOT NULL,\n  `sourceType` varchar(32) NOT NULL,\n  `sourceId` varchar(64) NULL,\n  `ruleKey` varchar(64) NULL,\n  `xpDelta` int NOT NULL,\n  `coinsDelta` int NOT NULL DEFAULT 0,\n  `reason` varchar(255) NOT NULL,\n  `status` varchar(20) NOT NULL DEFAULT 'applied',\n  `requestedByMemberId` bigint unsigned NULL,\n  `reviewedByMemberId` bigint unsigned NULL,\n  `createdAt` timestamp NOT NULL DEFAULT (now()),\n  PRIMARY KEY (`id`),\n  UNIQUE INDEX `xp_org_event_uq` (`orgId`, `eventKey`),\n  INDEX `xp_org_member_idx` (`orgId`, `memberId`, `createdAt`),\n  INDEX `xp_org_created_idx` (`orgId`, `createdAt`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
];
export const TABLE_META: { table: string; columns: { name: string; def: string; hasSqlDefault: boolean; isAuto: boolean }[]; indexes: { name: string; columns: string[]; unique: boolean }[] }[] = [
  {
    "table": "achievements",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "key",
        "def": "`key` varchar(64) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "icon",
        "def": "`icon` varchar(40) NOT NULL DEFAULT 'award'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(32) NOT NULL DEFAULT 'sales'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "xpReward",
        "def": "`xpReward` int NOT NULL DEFAULT 100",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "coinReward",
        "def": "`coinReward` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "conditionType",
        "def": "`conditionType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "conditionThreshold",
        "def": "`conditionThreshold` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "ach_org_key_uq",
        "columns": [
          "orgId",
          "key"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "activities",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "dealId",
        "def": "`dealId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "type",
        "def": "`type` varchar(24) NOT NULL DEFAULT 'note'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "body",
        "def": "`body` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "outcome",
        "def": "`outcome` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByName",
        "def": "`createdByName` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "act_org_cust_idx",
        "columns": [
          "orgId",
          "customerId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "aiBriefs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "dateKey",
        "def": "`dateKey` varchar(16) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "content",
        "def": "`content` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "aib_mem_date_uq",
        "columns": [
          "memberId",
          "dateKey"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "aiConversations",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "aic_org_mem_idx",
        "columns": [
          "orgId",
          "memberId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "aiMessages",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "conversationId",
        "def": "`conversationId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "role",
        "def": "`role` varchar(16) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "content",
        "def": "`content` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "proposedActions",
        "def": "`proposedActions` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "model",
        "def": "`model` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "aimsg_conv_idx",
        "columns": [
          "conversationId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "aiUsageLogs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "feature",
        "def": "`feature` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "model",
        "def": "`model` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "inputTokens",
        "def": "`inputTokens` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "outputTokens",
        "def": "`outputTokens` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "latencyMs",
        "def": "`latencyMs` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "errorType",
        "def": "`errorType` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isPublicDemo",
        "def": "`isPublicDemo` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "aiu_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "apiKeys",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "prefix",
        "def": "`prefix` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "keyHash",
        "def": "`keyHash` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "scopes",
        "def": "`scopes` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "lastUsedAt",
        "def": "`lastUsedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "revokedAt",
        "def": "`revokedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "apiKeys_keyHash_unique",
        "columns": [
          "keyHash"
        ],
        "unique": true
      },
      {
        "name": "apikey_org_idx",
        "columns": [
          "orgId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "auditLogs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "actorUserId",
        "def": "`actorUserId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "actorMemberId",
        "def": "`actorMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "actorName",
        "def": "`actorName` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "action",
        "def": "`action` varchar(80) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "entityType",
        "def": "`entityType` varchar(48) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "entityId",
        "def": "`entityId` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "summary",
        "def": "`summary` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "metadata",
        "def": "`metadata` json NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "ip",
        "def": "`ip` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "audit_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      },
      {
        "name": "audit_action_idx",
        "columns": [
          "action"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "blogPosts",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "slug",
        "def": "`slug` varchar(160) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "excerpt",
        "def": "`excerpt` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "content",
        "def": "`content` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(80) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "tags",
        "def": "`tags` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "coverAccent",
        "def": "`coverAccent` varchar(16) NOT NULL DEFAULT '#6334EB'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "authorName",
        "def": "`authorName` varchar(120) NOT NULL DEFAULT 'تیم پارامیس'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "seoTitle",
        "def": "`seoTitle` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "seoDescription",
        "def": "`seoDescription` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'draft'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "publishedAt",
        "def": "`publishedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "readingMinutes",
        "def": "`readingMinutes` int NOT NULL DEFAULT 5",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "blogPosts_slug_unique",
        "columns": [
          "slug"
        ],
        "unique": true
      },
      {
        "name": "blog_status_idx",
        "columns": [
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "bookings",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'appointment'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerName",
        "def": "`customerName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerPhone",
        "def": "`customerPhone` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "staffMemberId",
        "def": "`staffMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "propertyId",
        "def": "`propertyId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "catalogItemId",
        "def": "`catalogItemId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "resourceLabel",
        "def": "`resourceLabel` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "scheduledAt",
        "def": "`scheduledAt` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endAt",
        "def": "`endAt` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "durationMinutes",
        "def": "`durationMinutes` int NOT NULL DEFAULT 60",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "partySize",
        "def": "`partySize` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'scheduled'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "amount",
        "def": "`amount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "paymentStatus",
        "def": "`paymentStatus` varchar(20) NOT NULL DEFAULT 'unpaid'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "paidAt",
        "def": "`paidAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "paymentMethod",
        "def": "`paymentMethod` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "bk_org_sched_idx",
        "columns": [
          "orgId",
          "scheduledAt"
        ],
        "unique": false
      },
      {
        "name": "bk_org_staff_idx",
        "columns": [
          "orgId",
          "staffMemberId",
          "scheduledAt"
        ],
        "unique": false
      },
      {
        "name": "bk_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "branches",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "city",
        "def": "`city` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "address",
        "def": "`address` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "managerName",
        "def": "`managerName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isMain",
        "def": "`isMain` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "businessEvents",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "eventKey",
        "def": "`eventKey` varchar(180) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "eventType",
        "def": "`eventType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "value",
        "def": "`value` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "payload",
        "def": "`payload` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "bevent_org_key_uq",
        "columns": [
          "orgId",
          "eventKey"
        ],
        "unique": true
      },
      {
        "name": "bevent_org_type_idx",
        "columns": [
          "orgId",
          "eventType"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "catalogItems",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "sku",
        "def": "`sku` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(120) NOT NULL DEFAULT 'عمومی'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'product'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "price",
        "def": "`price` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "cost",
        "def": "`cost` bigint NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "durationMinutes",
        "def": "`durationMinutes` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "stockQty",
        "def": "`stockQty` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reorderPoint",
        "def": "`reorderPoint` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "supplierId",
        "def": "`supplierId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "unit",
        "def": "`unit` varchar(24) NOT NULL DEFAULT 'عدد'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isAvailable",
        "def": "`isAvailable` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "popularity",
        "def": "`popularity` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "variants",
        "def": "`variants` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "addons",
        "def": "`addons` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customData",
        "def": "`customData` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "cat_org_cat_idx",
        "columns": [
          "orgId",
          "category"
        ],
        "unique": false
      },
      {
        "name": "cat_org_kind_idx",
        "columns": [
          "orgId",
          "kind"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "cmsPages",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "pageKey",
        "def": "`pageKey` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "seoTitle",
        "def": "`seoTitle` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "seoDescription",
        "def": "`seoDescription` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "heroTitle",
        "def": "`heroTitle` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "heroSubtitle",
        "def": "`heroSubtitle` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "extra",
        "def": "`extra` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "cmsPages_pageKey_unique",
        "columns": [
          "pageKey"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "communicationLogs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "channel",
        "def": "`channel` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "recipient",
        "def": "`recipient` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "message",
        "def": "`message` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "provider",
        "def": "`provider` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "externalId",
        "def": "`externalId` varchar(80) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "comm_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "contactMessages",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "businessName",
        "def": "`businessName` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "industry",
        "def": "`industry` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "message",
        "def": "`message` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'contact'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'new'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "adminNote",
        "def": "`adminNote` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "contracts",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "contractNumber",
        "def": "`contractNumber` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'service'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "propertyId",
        "def": "`propertyId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "dealId",
        "def": "`dealId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "agentMemberId",
        "def": "`agentMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "value",
        "def": "`value` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "commissionRate",
        "def": "`commissionRate` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "commissionAmount",
        "def": "`commissionAmount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'draft'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "startsAt",
        "def": "`startsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endsAt",
        "def": "`endsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "signedAt",
        "def": "`signedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "con_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "con_org_ends_idx",
        "columns": [
          "orgId",
          "endsAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "coupons",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "code",
        "def": "`code` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "percentOff",
        "def": "`percentOff` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "maxUses",
        "def": "`maxUses` int NOT NULL DEFAULT 100",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "usedCount",
        "def": "`usedCount` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "validUntil",
        "def": "`validUntil` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "coupons_code_unique",
        "columns": [
          "code"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "customRoles",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "permissions",
        "def": "`permissions` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSystem",
        "def": "`isSystem` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "customers",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "code",
        "def": "`code` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "company",
        "def": "`company` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "city",
        "def": "`city` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "province",
        "def": "`province` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "address",
        "def": "`address` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "segment",
        "def": "`segment` varchar(24) NOT NULL DEFAULT 'new'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "source",
        "def": "`source` varchar(64) NULL DEFAULT 'مستقیم'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "tags",
        "def": "`tags` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "loyaltyPoints",
        "def": "`loyaltyPoints` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "totalSpend",
        "def": "`totalSpend` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "visitCount",
        "def": "`visitCount` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "lastVisitAt",
        "def": "`lastVisitAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "nextFollowUpAt",
        "def": "`nextFollowUpAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "assignedToMemberId",
        "def": "`assignedToMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customData",
        "def": "`customData` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "aiScore",
        "def": "`aiScore` int NOT NULL DEFAULT 50",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "deletedAt",
        "def": "`deletedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "cust_org_seg_idx",
        "columns": [
          "orgId",
          "segment"
        ],
        "unique": false
      },
      {
        "name": "cust_org_phone_idx",
        "columns": [
          "orgId",
          "phone"
        ],
        "unique": false
      },
      {
        "name": "cust_org_del_idx",
        "columns": [
          "orgId",
          "deletedAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "deals",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "value",
        "def": "`value` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "stage",
        "def": "`stage` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "probability",
        "def": "`probability` int NOT NULL DEFAULT 20",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "expectedCloseAt",
        "def": "`expectedCloseAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "closedAt",
        "def": "`closedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "lostReason",
        "def": "`lostReason` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "assignedToMemberId",
        "def": "`assignedToMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "source",
        "def": "`source` varchar(64) NULL DEFAULT 'ورودی وب‌سایت'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "commissionAmount",
        "def": "`commissionAmount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "deals_org_stage_idx",
        "columns": [
          "orgId",
          "stage"
        ],
        "unique": false
      },
      {
        "name": "deals_org_cust_idx",
        "columns": [
          "orgId",
          "customerId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "faqs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "question",
        "def": "`question` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "answer",
        "def": "`answer` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(80) NOT NULL DEFAULT 'عمومی'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "sortOrder",
        "def": "`sortOrder` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isPublished",
        "def": "`isPublished` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "feedback",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerName",
        "def": "`customerName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "rating",
        "def": "`rating` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "channel",
        "def": "`channel` varchar(24) NOT NULL DEFAULT 'in_person'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "comment",
        "def": "`comment` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "response",
        "def": "`response` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'new'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "relatedType",
        "def": "`relatedType` varchar(24) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "fb_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "files",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "key",
        "def": "`key` varchar(512) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "size",
        "def": "`size` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "contentType",
        "def": "`contentType` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "taskId",
        "def": "`taskId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "projectId",
        "def": "`projectId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "uploadedByMemberId",
        "def": "`uploadedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "uploadedByUserId",
        "def": "`uploadedByUserId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "files_key_uq",
        "columns": [
          "key"
        ],
        "unique": true
      },
      {
        "name": "files_org_task_idx",
        "columns": [
          "orgId",
          "taskId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "financeTransactions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "branchId",
        "def": "`branchId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "type",
        "def": "`type` varchar(16) NOT NULL DEFAULT 'income'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(80) NOT NULL DEFAULT 'عمومی'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "amount",
        "def": "`amount` bigint NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "paymentMethod",
        "def": "`paymentMethod` varchar(32) NOT NULL DEFAULT 'cash'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'paid'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "invoiceNumber",
        "def": "`invoiceNumber` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "originType",
        "def": "`originType` varchar(32) NOT NULL DEFAULT 'manual'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "originId",
        "def": "`originId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "occurredAt",
        "def": "`occurredAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "idempotencyKey",
        "def": "`idempotencyKey` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "fin_org_idem_uq",
        "columns": [
          "orgId",
          "idempotencyKey"
        ],
        "unique": true
      },
      {
        "name": "fin_org_type_date_idx",
        "columns": [
          "orgId",
          "type",
          "status",
          "occurredAt"
        ],
        "unique": false
      },
      {
        "name": "fin_org_origin_idx",
        "columns": [
          "orgId",
          "originType",
          "originId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "integrationLogs",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "provider",
        "def": "`provider` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "action",
        "def": "`action` varchar(64) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "requestSummary",
        "def": "`requestSummary` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "responseSummary",
        "def": "`responseSummary` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "ilog_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "integrations",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "provider",
        "def": "`provider` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'not_configured'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "credentials",
        "def": "`credentials` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "settings",
        "def": "`settings` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "lastCheckedAt",
        "def": "`lastCheckedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "lastError",
        "def": "`lastError` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "int_org_prov_uq",
        "columns": [
          "orgId",
          "provider"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "inventoryMovements",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "catalogItemId",
        "def": "`catalogItemId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "delta",
        "def": "`delta` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reason",
        "def": "`reason` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "balanceAfter",
        "def": "`balanceAfter` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "inv_org_item_idx",
        "columns": [
          "orgId",
          "catalogItemId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "invitations",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "displayName",
        "def": "`displayName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "jobRole",
        "def": "`jobRole` varchar(64) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "jobRoleLabel",
        "def": "`jobRoleLabel` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "permissions",
        "def": "`permissions` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "token",
        "def": "`token` varchar(80) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'pending'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "invitedByMemberId",
        "def": "`invitedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "acceptedByUserId",
        "def": "`acceptedByUserId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "expiresAt",
        "def": "`expiresAt` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "invitations_token_unique",
        "columns": [
          "token"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "loyaltyTransactions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "pointsDelta",
        "def": "`pointsDelta` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "balanceAfter",
        "def": "`balanceAfter` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reason",
        "def": "`reason` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "lt_org_cust_idx",
        "columns": [
          "orgId",
          "customerId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "memberAchievements",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "achievementId",
        "def": "`achievementId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "unlockedAt",
        "def": "`unlockedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "ma_mem_ach_uq",
        "columns": [
          "memberId",
          "achievementId"
        ],
        "unique": true
      },
      {
        "name": "ma_org_mem_idx",
        "columns": [
          "orgId",
          "memberId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "memberMissions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "missionId",
        "def": "`missionId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "currentValue",
        "def": "`currentValue` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'in_progress'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "claimedAt",
        "def": "`claimedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "mm_mis_mem_uq",
        "columns": [
          "missionId",
          "memberId"
        ],
        "unique": true
      },
      {
        "name": "mm_org_mem_idx",
        "columns": [
          "orgId",
          "memberId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "memberships",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "userId",
        "def": "`userId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "displayName",
        "def": "`displayName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "jobRole",
        "def": "`jobRole` varchar(64) NOT NULL DEFAULT 'member'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "jobRoleLabel",
        "def": "`jobRoleLabel` varchar(128) NOT NULL DEFAULT 'عضو تیم'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "permissions",
        "def": "`permissions` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customRoleId",
        "def": "`customRoleId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "branchId",
        "def": "`branchId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "branchName",
        "def": "`branchName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "teamName",
        "def": "`teamName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "department",
        "def": "`department` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'active'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "xp",
        "def": "`xp` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "coins",
        "def": "`coins` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "level",
        "def": "`level` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "streak",
        "def": "`streak` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "lastActiveDate",
        "def": "`lastActiveDate` varchar(16) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "avatarColor",
        "def": "`avatarColor` varchar(16) NULL DEFAULT '#6334EB'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "prefs",
        "def": "`prefs` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isDemoPersona",
        "def": "`isDemoPersona` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "mem_org_user_idx",
        "columns": [
          "orgId",
          "userId"
        ],
        "unique": false
      },
      {
        "name": "mem_org_email_idx",
        "columns": [
          "orgId",
          "email"
        ],
        "unique": false
      },
      {
        "name": "mem_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "missions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'daily'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "metric",
        "def": "`metric` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "targetValue",
        "def": "`targetValue` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "xpReward",
        "def": "`xpReward` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "coinReward",
        "def": "`coinReward` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "unitLabel",
        "def": "`unitLabel` varchar(32) NOT NULL DEFAULT ''",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'active'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "scopeMemberId",
        "def": "`scopeMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "teamName",
        "def": "`teamName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "periodStart",
        "def": "`periodStart` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "periodEnd",
        "def": "`periodEnd` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isAiGenerated",
        "def": "`isAiGenerated` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "mis_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "mis_org_kind_idx",
        "columns": [
          "orgId",
          "kind"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "notifications",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(32) NOT NULL DEFAULT 'system'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "body",
        "def": "`body` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "href",
        "def": "`href` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isRead",
        "def": "`isRead` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "readAt",
        "def": "`readAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "notif_org_mem_read_idx",
        "columns": [
          "orgId",
          "memberId",
          "isRead"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "onboardingDrafts",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "userId",
        "def": "`userId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "currentStep",
        "def": "`currentStep` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "data",
        "def": "`data` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "onboardingDrafts_userId_unique",
        "columns": [
          "userId"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "orders",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "orderNumber",
        "def": "`orderNumber` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'pos'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'pending'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "paymentStatus",
        "def": "`paymentStatus` varchar(24) NOT NULL DEFAULT 'unpaid'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerName",
        "def": "`customerName` varchar(255) NOT NULL DEFAULT 'مشتری حضوری'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "assignedToMemberId",
        "def": "`assignedToMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "branchId",
        "def": "`branchId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "tableLabel",
        "def": "`tableLabel` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "subtotal",
        "def": "`subtotal` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "discount",
        "def": "`discount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "total",
        "def": "`total` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "costTotal",
        "def": "`costTotal` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "items",
        "def": "`items` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "paidAt",
        "def": "`paidAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "completedAt",
        "def": "`completedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "source",
        "def": "`source` varchar(24) NOT NULL DEFAULT 'manual'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "ord_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "ord_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      },
      {
        "name": "ord_org_cust_idx",
        "columns": [
          "orgId",
          "customerId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "organizations",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "slug",
        "def": "`slug` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "industry",
        "def": "`industry` varchar(64) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "templateVersion",
        "def": "`templateVersion` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(120) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "size",
        "def": "`size` varchar(32) NULL DEFAULT 'small'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "employeeCount",
        "def": "`employeeCount` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "branchesCount",
        "def": "`branchesCount` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "province",
        "def": "`province` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "city",
        "def": "`city` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "address",
        "def": "`address` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "timezone",
        "def": "`timezone` varchar(64) NOT NULL DEFAULT 'Asia/Tehran'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "currency",
        "def": "`currency` varchar(8) NOT NULL DEFAULT 'IRT'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "calendar",
        "def": "`calendar` varchar(16) NOT NULL DEFAULT 'jalali'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "locale",
        "def": "`locale` varchar(8) NOT NULL DEFAULT 'fa'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "accentColor",
        "def": "`accentColor` varchar(16) NOT NULL DEFAULT '#6334EB'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "enabledModules",
        "def": "`enabledModules` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "pipelineStages",
        "def": "`pipelineStages` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customFields",
        "def": "`customFields` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customViews",
        "def": "`customViews` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "dashboardWidgets",
        "def": "`dashboardWidgets` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "navOrder",
        "def": "`navOrder` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "hiddenModules",
        "def": "`hiddenModules` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "xpRulesEnabled",
        "def": "`xpRulesEnabled` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "xpRulesOverrides",
        "def": "`xpRulesOverrides` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "planId",
        "def": "`planId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "subscriptionStatus",
        "def": "`subscriptionStatus` varchar(24) NOT NULL DEFAULT 'trialing'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "trialEndsAt",
        "def": "`trialEndsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "currentPeriodEnd",
        "def": "`currentPeriodEnd` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "couponCode",
        "def": "`couponCode` varchar(40) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isDemo",
        "def": "`isDemo` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "demoKey",
        "def": "`demoKey` varchar(40) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSampleAllowed",
        "def": "`isSampleAllowed` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "aiQuotaOverride",
        "def": "`aiQuotaOverride` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "settings",
        "def": "`settings` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "suspendedAt",
        "def": "`suspendedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "organizations_slug_unique",
        "columns": [
          "slug"
        ],
        "unique": true
      },
      {
        "name": "organizations_demoKey_unique",
        "columns": [
          "demoKey"
        ],
        "unique": true
      },
      {
        "name": "org_industry_idx",
        "columns": [
          "industry"
        ],
        "unique": false
      },
      {
        "name": "org_sub_status_idx",
        "columns": [
          "subscriptionStatus"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "paymentTransactions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "subscriptionId",
        "def": "`subscriptionId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "planId",
        "def": "`planId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "gateway",
        "def": "`gateway` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "authority",
        "def": "`authority` varchar(80) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "refId",
        "def": "`refId` varchar(80) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "amountToman",
        "def": "`amountToman` bigint NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "invoiceNumber",
        "def": "`invoiceNumber` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "callbackStatus",
        "def": "`callbackStatus` varchar(24) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "verifiedAt",
        "def": "`verifiedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "paidAt",
        "def": "`paidAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "rawResponse",
        "def": "`rawResponse` json NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "paymentTransactions_authority_unique",
        "columns": [
          "authority"
        ],
        "unique": true
      },
      {
        "name": "pay_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      },
      {
        "name": "pay_status_idx",
        "columns": [
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "plans",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "code",
        "def": "`code` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "nameFa",
        "def": "`nameFa` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "nameEn",
        "def": "`nameEn` varchar(120) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "tagline",
        "def": "`tagline` varchar(255) NOT NULL DEFAULT ''",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "monthlyPrice",
        "def": "`monthlyPrice` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "yearlyPrice",
        "def": "`yearlyPrice` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "limits",
        "def": "`limits` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "features",
        "def": "`features` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "sortOrder",
        "def": "`sortOrder` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "plans_code_unique",
        "columns": [
          "code"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "projects",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "code",
        "def": "`code` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerName",
        "def": "`customerName` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "ownerMemberId",
        "def": "`ownerMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(40) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "priority",
        "def": "`priority` varchar(16) NOT NULL DEFAULT 'medium'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "budget",
        "def": "`budget` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "cost",
        "def": "`cost` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "progress",
        "def": "`progress` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "startsAt",
        "def": "`startsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "dueAt",
        "def": "`dueAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "completedAt",
        "def": "`completedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "attrs",
        "def": "`attrs` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "tags",
        "def": "`tags` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "prj_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "prj_org_kind_idx",
        "columns": [
          "orgId",
          "kind"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "promotions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "code",
        "def": "`code` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "kind",
        "def": "`kind` varchar(24) NOT NULL DEFAULT 'discount'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "discountPercent",
        "def": "`discountPercent` int NOT NULL DEFAULT 10",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "discountAmount",
        "def": "`discountAmount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "usedCount",
        "def": "`usedCount` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "maxUses",
        "def": "`maxUses` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "minOrderAmount",
        "def": "`minOrderAmount` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "startsAt",
        "def": "`startsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endsAt",
        "def": "`endsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "properties",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "code",
        "def": "`code` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "propertyType",
        "def": "`propertyType` varchar(32) NOT NULL DEFAULT 'apartment'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "transactionType",
        "def": "`transactionType` varchar(24) NOT NULL DEFAULT 'sale'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'available'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "city",
        "def": "`city` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "district",
        "def": "`district` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "address",
        "def": "`address` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "areaSqm",
        "def": "`areaSqm` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "rooms",
        "def": "`rooms` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "yearBuilt",
        "def": "`yearBuilt` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "floor",
        "def": "`floor` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "price",
        "def": "`price` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "deposit",
        "def": "`deposit` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "rent",
        "def": "`rent` bigint NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "amenities",
        "def": "`amenities` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "features",
        "def": "`features` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "ownerCustomerId",
        "def": "`ownerCustomerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "assignedAgentMemberId",
        "def": "`assignedAgentMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "views",
        "def": "`views` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "prop_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "prop_org_tx_idx",
        "columns": [
          "orgId",
          "transactionType"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "pushSubscriptions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endpoint",
        "def": "`endpoint` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "keys",
        "def": "`keys` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "redemptions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "rewardId",
        "def": "`rewardId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "rewardTitle",
        "def": "`rewardTitle` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "costCoins",
        "def": "`costCoins` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'pending'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "reviewedByMemberId",
        "def": "`reviewedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reviewedAt",
        "def": "`reviewedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "red_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "rewards",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "costCoins",
        "def": "`costCoins` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(24) NOT NULL DEFAULT 'perk'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "stock",
        "def": "`stock` int NOT NULL DEFAULT -1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "savedReports",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reportType",
        "def": "`reportType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "filters",
        "def": "`filters` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "shifts",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "branchName",
        "def": "`branchName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "date",
        "def": "`date` varchar(16) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "startTime",
        "def": "`startTime` varchar(8) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endTime",
        "def": "`endTime` varchar(8) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "roleLabel",
        "def": "`roleLabel` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'scheduled'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "checkInAt",
        "def": "`checkInAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "checkOutAt",
        "def": "`checkOutAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "shift_org_date_idx",
        "columns": [
          "orgId",
          "date"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "subscriptions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "planId",
        "def": "`planId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "billingCycle",
        "def": "`billingCycle` varchar(16) NOT NULL DEFAULT 'monthly'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "startedAt",
        "def": "`startedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "currentPeriodEnd",
        "def": "`currentPeriodEnd` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "trialEndsAt",
        "def": "`trialEndsAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "cancelledAt",
        "def": "`cancelledAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "couponCode",
        "def": "`couponCode` varchar(40) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "discountPercent",
        "def": "`discountPercent` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "autoRenew",
        "def": "`autoRenew` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "sub_org_idx",
        "columns": [
          "orgId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "suppliers",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "contactName",
        "def": "`contactName` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "category",
        "def": "`category` varchar(120) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "leadTimeDays",
        "def": "`leadTimeDays` int NOT NULL DEFAULT 3",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "notes",
        "def": "`notes` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "supportTickets",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "userId",
        "def": "`userId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "subject",
        "def": "`subject` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "body",
        "def": "`body` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "priority",
        "def": "`priority` varchar(16) NOT NULL DEFAULT 'normal'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'open'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "adminReply",
        "def": "`adminReply` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "taskComments",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "taskId",
        "def": "`taskId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "authorName",
        "def": "`authorName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "body",
        "def": "`body` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "task_comment_org_task_idx",
        "columns": [
          "orgId",
          "taskId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "tasks",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'todo'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "priority",
        "def": "`priority` varchar(16) NOT NULL DEFAULT 'medium'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "dueAt",
        "def": "`dueAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "assignedToMemberId",
        "def": "`assignedToMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "customerId",
        "def": "`customerId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "relatedType",
        "def": "`relatedType` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "relatedId",
        "def": "`relatedId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "source",
        "def": "`source` varchar(24) NOT NULL DEFAULT 'manual'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "xpReward",
        "def": "`xpReward` int NOT NULL DEFAULT 20",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "completedAt",
        "def": "`completedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "completedByMemberId",
        "def": "`completedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "idempotencyKey",
        "def": "`idempotencyKey` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isSample",
        "def": "`isSample` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "task_org_status_idx",
        "columns": [
          "orgId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "task_org_assignee_idx",
        "columns": [
          "orgId",
          "assignedToMemberId",
          "status"
        ],
        "unique": false
      },
      {
        "name": "task_org_idem_uq",
        "columns": [
          "orgId",
          "idempotencyKey"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "teamBattles",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "title",
        "def": "`title` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "metric",
        "def": "`metric` varchar(32) NOT NULL DEFAULT 'xp'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "teamAName",
        "def": "`teamAName` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "teamBName",
        "def": "`teamBName` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "startsAt",
        "def": "`startsAt` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "endsAt",
        "def": "`endsAt` timestamp NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'active'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "xpReward",
        "def": "`xpReward` int NOT NULL DEFAULT 300",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "teams",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "color",
        "def": "`color` varchar(16) NULL DEFAULT '#6334EB'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "leadMemberId",
        "def": "`leadMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "templateRegistry",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "templateKey",
        "def": "`templateKey` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "version",
        "def": "`version` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL DEFAULT 'published'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "nameFa",
        "def": "`nameFa` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "nameEn",
        "def": "`nameEn` varchar(128) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "overrides",
        "def": "`overrides` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "updatedByUserId",
        "def": "`updatedByUserId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "templateRegistry_templateKey_unique",
        "columns": [
          "templateKey"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "users",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "unionId",
        "def": "`unionId` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "email",
        "def": "`email` varchar(320) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "avatar",
        "def": "`avatar` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "role",
        "def": "`role` enum('user','admin') NOT NULL DEFAULT 'user'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "passwordHash",
        "def": "`passwordHash` varchar(255) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "phone",
        "def": "`phone` varchar(32) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "emailVerified",
        "def": "`emailVerified` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "emailVerifyToken",
        "def": "`emailVerifyToken` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "resetToken",
        "def": "`resetToken` varchar(128) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "resetTokenExpiresAt",
        "def": "`resetTokenExpiresAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "suspendedAt",
        "def": "`suspendedAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "twoFactorSecret",
        "def": "`twoFactorSecret` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "twoFactorEnabled",
        "def": "`twoFactorEnabled` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "preferredLocale",
        "def": "`preferredLocale` varchar(8) NOT NULL DEFAULT 'fa'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "lastSignInAt",
        "def": "`lastSignInAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "users_unionId_unique",
        "columns": [
          "unionId"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "webhookDeliveries",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "webhookId",
        "def": "`webhookId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "eventType",
        "def": "`eventType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "statusCode",
        "def": "`statusCode` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "success",
        "def": "`success` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "responseText",
        "def": "`responseText` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "whd_org_idx",
        "columns": [
          "orgId"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "webhooks",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "url",
        "def": "`url` text NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "events",
        "def": "`events` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "secret",
        "def": "`secret` varchar(80) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "lastStatus",
        "def": "`lastStatus` int NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "lastTriggeredAt",
        "def": "`lastTriggeredAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": []
  },
  {
    "table": "workflowRuns",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "workflowId",
        "def": "`workflowId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "workflowName",
        "def": "`workflowName` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "triggerEventId",
        "def": "`triggerEventId` varchar(180) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "triggerType",
        "def": "`triggerType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(24) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "stepsLog",
        "def": "`stepsLog` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "stateSnapshot",
        "def": "`stateSnapshot` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "error",
        "def": "`error` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "durationMs",
        "def": "`durationMs` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isTest",
        "def": "`isTest` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "triggeredByMemberId",
        "def": "`triggeredByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "wfrun_wf_trig_uq",
        "columns": [
          "workflowId",
          "triggerEventId"
        ],
        "unique": true
      },
      {
        "name": "wfrun_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "workflows",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "name",
        "def": "`name` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "description",
        "def": "`description` text NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isActive",
        "def": "`isActive` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "triggerType",
        "def": "`triggerType` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "nodes",
        "def": "`nodes` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "edges",
        "def": "`edges` json NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "version",
        "def": "`version` int NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "runCount",
        "def": "`runCount` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "lastRunAt",
        "def": "`lastRunAt` timestamp NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdByMemberId",
        "def": "`createdByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "isTemplateInstalled",
        "def": "`isTemplateInstalled` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "wf_org_active_idx",
        "columns": [
          "orgId",
          "isActive"
        ],
        "unique": false
      }
    ]
  },
  {
    "table": "xpRules",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "ruleKey",
        "def": "`ruleKey` varchar(64) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "label",
        "def": "`label` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "metric",
        "def": "`metric` varchar(48) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "xpAmount",
        "def": "`xpAmount` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "coinAmount",
        "def": "`coinAmount` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "dailyCap",
        "def": "`dailyCap` int NOT NULL DEFAULT 5",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "isEnabled",
        "def": "`isEnabled` boolean NOT NULL DEFAULT 1",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "requiresApproval",
        "def": "`requiresApproval` boolean NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "updatedAt",
        "def": "`updatedAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "xprule_org_key_uq",
        "columns": [
          "orgId",
          "ruleKey"
        ],
        "unique": true
      }
    ]
  },
  {
    "table": "xpTransactions",
    "columns": [
      {
        "name": "id",
        "def": "`id` bigint unsigned AUTO_INCREMENT NOT NULL",
        "hasSqlDefault": false,
        "isAuto": true
      },
      {
        "name": "orgId",
        "def": "`orgId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "memberId",
        "def": "`memberId` bigint unsigned NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "eventKey",
        "def": "`eventKey` varchar(160) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "sourceType",
        "def": "`sourceType` varchar(32) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "sourceId",
        "def": "`sourceId` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "ruleKey",
        "def": "`ruleKey` varchar(64) NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "xpDelta",
        "def": "`xpDelta` int NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "coinsDelta",
        "def": "`coinsDelta` int NOT NULL DEFAULT 0",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "reason",
        "def": "`reason` varchar(255) NOT NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "status",
        "def": "`status` varchar(20) NOT NULL DEFAULT 'applied'",
        "hasSqlDefault": true,
        "isAuto": false
      },
      {
        "name": "requestedByMemberId",
        "def": "`requestedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "reviewedByMemberId",
        "def": "`reviewedByMemberId` bigint unsigned NULL",
        "hasSqlDefault": false,
        "isAuto": false
      },
      {
        "name": "createdAt",
        "def": "`createdAt` timestamp NOT NULL DEFAULT (now())",
        "hasSqlDefault": true,
        "isAuto": false
      }
    ],
    "indexes": [
      {
        "name": "xp_org_event_uq",
        "columns": [
          "orgId",
          "eventKey"
        ],
        "unique": true
      },
      {
        "name": "xp_org_member_idx",
        "columns": [
          "orgId",
          "memberId",
          "createdAt"
        ],
        "unique": false
      },
      {
        "name": "xp_org_created_idx",
        "columns": [
          "orgId",
          "createdAt"
        ],
        "unique": false
      }
    ]
  }
];
