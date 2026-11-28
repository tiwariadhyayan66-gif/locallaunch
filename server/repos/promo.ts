import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db";
import { promoVideos, type PromoVideo, type StoryboardScene } from "../../drizzle/schema";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available");
  return instance;
}

export async function latestPromo(businessId: number, language: "en" | "kn"): Promise<PromoVideo | undefined> {
  const rows = await (await db())
    .select()
    .from(promoVideos)
    .where(and(eq(promoVideos.businessId, businessId), eq(promoVideos.language, language)))
    .orderBy(desc(promoVideos.id))
    .limit(1);
  return rows[0];
}

export async function listPromos(businessId: number): Promise<PromoVideo[]> {
  return (await db())
    .select()
    .from(promoVideos)
    .where(eq(promoVideos.businessId, businessId))
    .orderBy(desc(promoVideos.id));
}

export async function createPromo(params: {
  businessId: number;
  language: "en" | "kn";
  storyboard: StoryboardScene[];
  audioTrack?: string;
  status?: "rendering" | "ready" | "failed";
}): Promise<number> {
  const [result] = await (await db())
    .insert(promoVideos)
    .values({
      businessId: params.businessId,
      language: params.language,
      storyboard: params.storyboard,
      audioTrack: params.audioTrack ?? "warm",
      status: params.status ?? "rendering",
    })
    .$returningId();
  return result.id;
}

export async function updatePromo(id: number, patch: Partial<typeof promoVideos.$inferInsert>) {
  await (await db()).update(promoVideos).set(patch).where(eq(promoVideos.id, id));
}

export async function getPromo(businessId: number, id: number): Promise<PromoVideo | undefined> {
  const rows = await (await db())
    .select()
    .from(promoVideos)
    .where(and(eq(promoVideos.id, id), eq(promoVideos.businessId, businessId)))
    .limit(1);
  return rows[0];
}
