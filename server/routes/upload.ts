import type { Express, Request, Response } from "express";
import { sdk } from "../_core/sdk";
import { storagePut } from "../storage";
import * as businessRepo from "../repos/business";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export function registerUploadRoute(app: Express) {
  app.post("/api/upload", async (req: Request, res: Response) => {
    let user;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      res.status(401).json({ error: "Sign in to upload photos." });
      return;
    }

    const { dataUrl, contentType, filename } = (req.body ?? {}) as {
      dataUrl?: string;
      contentType?: string;
      filename?: string;
    };
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
      res.status(400).json({ error: "Send the photo as a data URL." });
      return;
    }
    const match = dataUrl.match(/^data:([a-z0-9/+.-]+);base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: "That file could not be read as an image." });
      return;
    }
    const mime = (contentType || match[1]).toLowerCase();
    if (!ALLOWED.has(mime)) {
      res.status(400).json({ error: "Use a JPG, PNG or WebP photo." });
      return;
    }
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0) {
      res.status(400).json({ error: "That photo is empty." });
      return;
    }
    if (buffer.length > MAX_BYTES) {
      res.status(413).json({ error: "Photos must be under 8 MB. Try a smaller image." });
      return;
    }

    try {
      const business = await businessRepo.getBusinessByOwner(user.id);
      const scope = business ? `business/${business.id}` : `user/${user.id}`;
      const safeName = (filename || "photo").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-60);
      const uploaded = await storagePut(`${scope}/photos/${safeName}`, buffer, mime);
      res.json({ key: uploaded.key, url: uploaded.url });
    } catch (error) {
      console.error("[upload] failed", error);
      res.status(500).json({ error: "The photo could not be stored. Please try again." });
    }
  });
}
