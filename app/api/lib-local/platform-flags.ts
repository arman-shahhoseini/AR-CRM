import { eq } from "drizzle-orm";
import { cmsPages } from "@db/schema";
import { getDb } from "../queries/connection";

export interface PlatformFlags {
  maintenanceMode: boolean;
  publicDemoEnabled: boolean;
  registrationEnabled: boolean;
}

/** Reads platform-wide flags saved by Super Admin (safe defaults when row is absent). */
export async function getPlatformFlags(): Promise<PlatformFlags> {
  try {
    const row = (await getDb().select({ extra: cmsPages.extra }).from(cmsPages).where(eq(cmsPages.pageKey, "platform_settings")).limit(1))[0];
    const extra = (row?.extra ?? {}) as Record<string, unknown>;
    return {
      maintenanceMode: extra.maintenanceMode === true,
      publicDemoEnabled: extra.publicDemoEnabled !== false,
      registrationEnabled: extra.registrationEnabled !== false,
    };
  } catch {
    return { maintenanceMode: false, publicDemoEnabled: true, registrationEnabled: true };
  }
}
