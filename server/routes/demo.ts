import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import type { Express, Request, Response } from "express";
import { getSessionCookieOptions } from "../_core/cookies";
import { sdk } from "../_core/sdk";
import { getUserByOpenId } from "../db";
import * as businessRepo from "../repos/business";
import * as promoRepo from "../repos/promo";
import { startPromoRender } from "../promo/service";
import { ffmpegAvailable } from "../promo/render";
import { DEMO_OPEN_ID, DEMO_SLUG, ensureSeed } from "../seed";

/**
 * One-click demo account: a real signed session for the seeded demo owner, so the
 * app can be presented without signup. Real owners still sign in with Manus OAuth.
 */
export function registerDemoRoutes(app: Express) {
  app.post("/api/demo/login", async (req: Request, res: Response) => {
    try {
      await ensureSeed();
      const user = await getUserByOpenId(DEMO_OPEN_ID);
      if (!user) {
        res.status(503).json({ error: "The demo café is still being prepared. Try again in a moment." });
        return;
      }
      const token = await sdk.createSessionToken(DEMO_OPEN_ID, {
        name: user.name ?? "Demo owner",
        expiresInMs: ONE_YEAR_MS,
      });
      res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: ONE_YEAR_MS });

      // Kick off the demo promo video in the background with the visitor's real origin,
      // so the QR code inside it points at a reachable storefront URL.
      const origin = typeof req.body?.origin === "string" ? req.body.origin.slice(0, 200) : "";
      const business = await businessRepo.getBusinessByOwner(user.id);
      if (business && origin.startsWith("http") && ffmpegAvailable()) {
        const existing = await promoRepo.latestPromo(business.id, "en");
        const needsRender = !existing || existing.status === "failed";
        if (needsRender) {
          startPromoRender({
            business,
            language: "en",
            storefrontUrl: `${origin.replace(/\/$/, "")}/s/${DEMO_SLUG}`,
          }).catch(error => console.warn("[demo] promo render could not start:", error));
        }
      }

      res.json({ ok: true, name: user.name, demo: true });
    } catch (error) {
      console.error("[demo] login failed", error);
      res.status(500).json({ error: "Demo sign-in failed. Please try again." });
    }
  });
}
