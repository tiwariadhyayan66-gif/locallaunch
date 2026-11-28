/**
 * Renders the 30-second promo for the gym and coaching samples so the admin dashboard shows
 * ready videos across verticals. Usage: pnpm tsx scripts/render-sample-promos.ts [origin]
 */
import { getDb } from "../server/db";
import { businesses } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { startPromoRender } from "../server/promo/service";

const origin = process.argv[2] ?? "https://locallaunch-8sy2tsjb.manus.space";

async function main() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  for (const slug of ["iron-yard-fitness", "scholar-academy"]) {
    const [business] = await db.select().from(businesses).where(eq(businesses.slug, slug)).limit(1);
    if (!business) continue;
    const result = await startPromoRender({
      business,
      language: "en",
      storefrontUrl: `${origin}/s/${slug}`,
    });
    console.log(`[promo] ${slug}: queued #${result.id}`);
  }
  // The renderer runs in the background inside this process; give it time to finish.
  setTimeout(() => process.exit(0), 120_000);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
