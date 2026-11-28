import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../db";
import { contentDrafts, type ContentDraft, type ContentPayload } from "../../drizzle/schema";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available");
  return instance;
}

export type DraftKind = "storefront" | "promo" | "translation" | "reply";
export type DraftLanguage = "en" | "kn";

export async function listDrafts(businessId: number): Promise<ContentDraft[]> {
  return (await db())
    .select()
    .from(contentDrafts)
    .where(eq(contentDrafts.businessId, businessId))
    .orderBy(desc(contentDrafts.id));
}

/** The most recent draft for a kind/language, regardless of approval state. */
export async function getLatestDraft(
  businessId: number,
  kind: DraftKind,
  language: DraftLanguage,
): Promise<ContentDraft | undefined> {
  const rows = await (await db())
    .select()
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.businessId, businessId),
        eq(contentDrafts.kind, kind),
        eq(contentDrafts.language, language),
      ),
    )
    .orderBy(desc(contentDrafts.id))
    .limit(1);
  return rows[0];
}

export async function getApprovedDraft(
  businessId: number,
  kind: DraftKind,
  language: DraftLanguage,
): Promise<ContentDraft | undefined> {
  const rows = await (await db())
    .select()
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.businessId, businessId),
        eq(contentDrafts.kind, kind),
        eq(contentDrafts.language, language),
        eq(contentDrafts.status, "approved"),
      ),
    )
    .orderBy(desc(contentDrafts.id))
    .limit(1);
  return rows[0];
}

export async function createDraft(params: {
  businessId: number;
  kind: DraftKind;
  language: DraftLanguage;
  title: string;
  payload: ContentPayload;
  claims: string[];
  status?: "draft" | "approved" | "needs_review";
  sourceId?: number | null;
}): Promise<number> {
  const [result] = await (await db())
    .insert(contentDrafts)
    .values({
      businessId: params.businessId,
      kind: params.kind,
      language: params.language,
      title: params.title,
      payload: params.payload,
      claims: params.claims,
      status: params.status ?? (params.claims.length > 0 ? "needs_review" : "draft"),
      sourceId: params.sourceId ?? null,
    })
    .$returningId();
  return result.id;
}

export async function updateDraft(
  businessId: number,
  id: number,
  patch: Partial<typeof contentDrafts.$inferInsert>,
) {
  await (await db())
    .update(contentDrafts)
    .set(patch)
    .where(and(eq(contentDrafts.id, id), eq(contentDrafts.businessId, businessId)));
}

export async function getDraft(businessId: number, id: number): Promise<ContentDraft | undefined> {
  const rows = await (await db())
    .select()
    .from(contentDrafts)
    .where(and(eq(contentDrafts.id, id), eq(contentDrafts.businessId, businessId)))
    .limit(1);
  return rows[0];
}
