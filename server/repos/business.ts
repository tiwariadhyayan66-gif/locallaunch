import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  businesses,
  connections,
  mediaAssets,
  menuItems,
  type Business,
  type MediaAsset,
  type MenuItem,
} from "../../drizzle/schema";
import type { BusinessInput, MenuItemInput } from "../../shared/domain";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available");
  return instance;
}

export async function getBusinessByOwner(ownerId: number): Promise<Business | undefined> {
  const rows = await (await db())
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, ownerId))
    .orderBy(asc(businesses.id))
    .limit(1);
  return rows[0];
}

export async function getBusinessById(id: number): Promise<Business | undefined> {
  const rows = await (await db()).select().from(businesses).where(eq(businesses.id, id)).limit(1);
  return rows[0];
}

export async function getBusinessBySlug(slug: string): Promise<Business | undefined> {
  const rows = await (await db()).select().from(businesses).where(eq(businesses.slug, slug)).limit(1);
  return rows[0];
}

export async function slugExists(slug: string) {
  const rows = await (await db()).select({ id: businesses.id }).from(businesses).where(eq(businesses.slug, slug)).limit(1);
  return rows.length > 0;
}

export async function createBusiness(
  ownerId: number,
  input: BusinessInput,
  slug: string,
  isSample = false,
): Promise<number> {
  const [result] = await (await db())
    .insert(businesses)
    .values({
      ownerId,
      slug,
      name: input.name,
      type: input.type,
      tagline: input.tagline || null,
      description: input.description,
      neighborhood: input.neighborhood,
      address: input.address || null,
      hours: input.hours,
      phone: input.phone,
      whatsapp: input.whatsapp || input.phone,
      language: input.language,
      isSample,
    })
    .$returningId();
  return result.id;
}

export async function updateBusiness(id: number, patch: Partial<typeof businesses.$inferInsert>) {
  await (await db()).update(businesses).set(patch).where(eq(businesses.id, id));
}

export async function listMenu(businessId: number): Promise<MenuItem[]> {
  return (await db())
    .select()
    .from(menuItems)
    .where(eq(menuItems.businessId, businessId))
    .orderBy(asc(menuItems.position), asc(menuItems.id));
}

export async function replaceMenu(businessId: number, items: MenuItemInput[]) {
  const d = await db();
  await d.delete(menuItems).where(eq(menuItems.businessId, businessId));
  if (items.length === 0) return;
  await d.insert(menuItems).values(
    items.map((item, index) => ({
      businessId,
      name: item.name,
      nameKn: item.nameKn || null,
      description: item.description || null,
      price: item.price,
      category: item.category,
      isHighlight: item.isHighlight,
      position: index,
    })),
  );
}

export async function listMedia(businessId: number): Promise<MediaAsset[]> {
  return (await db())
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.businessId, businessId))
    .orderBy(asc(mediaAssets.position), asc(mediaAssets.id));
}

export async function listApprovedMedia(businessId: number): Promise<MediaAsset[]> {
  return (await db())
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.businessId, businessId), eq(mediaAssets.approved, true)))
    .orderBy(asc(mediaAssets.position), asc(mediaAssets.id));
}

export async function addMedia(
  businessId: number,
  storageKey: string,
  caption: string | null,
  position: number,
  kind: "upload" | "generated" = "upload",
): Promise<number> {
  const [result] = await (await db())
    .insert(mediaAssets)
    .values({ businessId, storageKey, caption, position, kind, approved: false })
    .$returningId();
  return result.id;
}

export async function updateMedia(
  businessId: number,
  id: number,
  patch: Partial<typeof mediaAssets.$inferInsert>,
) {
  await (await db())
    .update(mediaAssets)
    .set(patch)
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.businessId, businessId)));
}

export async function setHeroPhoto(businessId: number, id: number) {
  const d = await db();
  await d.update(mediaAssets).set({ isHero: false }).where(eq(mediaAssets.businessId, businessId));
  await d
    .update(mediaAssets)
    .set({ isHero: true, approved: true })
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.businessId, businessId)));
}

export async function removeMedia(businessId: number, id: number) {
  await (await db())
    .delete(mediaAssets)
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.businessId, businessId)));
}

export async function countApprovedMedia(businessId: number) {
  const rows = await listApprovedMedia(businessId);
  return rows.length;
}

export async function listConnections(businessId: number) {
  return (await db())
    .select()
    .from(connections)
    .where(eq(connections.businessId, businessId))
    .orderBy(asc(connections.id));
}

export async function ensureConnections(businessId: number) {
  const d = await db();
  for (const provider of ["email", "whatsapp", "sheets"] as const) {
    await d
      .insert(connections)
      .values({ businessId, provider, status: "not_connected" })
      .onDuplicateKeyUpdate({ set: { status: "not_connected" } });
  }
}

export async function latestPublishedBusiness(): Promise<Business | undefined> {
  const rows = await (await db())
    .select()
    .from(businesses)
    .where(eq(businesses.status, "published"))
    .orderBy(desc(businesses.publishedAt))
    .limit(1);
  return rows[0];
}
