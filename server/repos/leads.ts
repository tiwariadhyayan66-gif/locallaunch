import { and, desc, eq, lt } from "drizzle-orm";
import { getDb } from "../db";
import { leads, type Lead } from "../../drizzle/schema";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available");
  return instance;
}

export async function createLead(params: {
  businessId: number;
  name: string;
  phone?: string | null;
  email?: string | null;
  message: string;
  language: "en" | "kn";
}): Promise<number> {
  const [result] = await (await db())
    .insert(leads)
    .values({
      businessId: params.businessId,
      name: params.name,
      phone: params.phone || null,
      email: params.email || null,
      message: params.message,
      language: params.language,
      status: "new",
    })
    .$returningId();
  return result.id;
}

export async function listLeads(businessId: number): Promise<Lead[]> {
  return (await db())
    .select()
    .from(leads)
    .where(eq(leads.businessId, businessId))
    .orderBy(desc(leads.id));
}

export async function getLead(businessId: number, id: number): Promise<Lead | undefined> {
  const rows = await (await db())
    .select()
    .from(leads)
    .where(and(eq(leads.id, id), eq(leads.businessId, businessId)))
    .limit(1);
  return rows[0];
}

export async function updateLead(businessId: number, id: number, patch: Partial<typeof leads.$inferInsert>) {
  await (await db())
    .update(leads)
    .set(patch)
    .where(and(eq(leads.id, id), eq(leads.businessId, businessId)));
}

export async function dueReminders(businessId: number): Promise<Lead[]> {
  return (await db())
    .select()
    .from(leads)
    .where(and(eq(leads.businessId, businessId), lt(leads.reminderDueAt, new Date())))
    .orderBy(desc(leads.reminderDueAt));
}
