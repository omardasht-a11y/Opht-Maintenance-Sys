import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings, type Settings } from "@/db/schema";

const SETTINGS_ID = "default";

/** Returns the singleton settings row, creating it on first access. */
export async function getSettings(): Promise<Settings> {
  const [existing] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, SETTINGS_ID))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(settings)
    .values({ id: SETTINGS_ID })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  // Another request created it concurrently.
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, SETTINGS_ID))
    .limit(1);
  return row;
}
