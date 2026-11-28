import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

/** A café or bakery owned by exactly one user. */
export const businesses = mysqlTable(
  "businesses",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerId: int("ownerId").notNull(),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    type: mysqlEnum("type", ["cafe", "bakery", "restaurant", "gym", "coaching", "salon"]).notNull().default("cafe"),
    tagline: varchar("tagline", { length: 200 }),
    description: text("description"),
    neighborhood: varchar("neighborhood", { length: 160 }),
    address: text("address"),
    /** [{ day: "Mon", closed: false, open: "08:00", close: "21:00" }] */
    hours: json("hours").$type<BusinessHour[]>().notNull(),
    phone: varchar("phone", { length: 40 }),
    whatsapp: varchar("whatsapp", { length: 40 }),
    language: mysqlEnum("language", ["en", "kn"]).notNull().default("en"),
    status: mysqlEnum("status", ["draft", "published"]).notNull().default("draft"),
    publishedAt: timestamp("publishedAt"),
    isSample: boolean("isSample").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [uniqueIndex("businesses_slug_idx").on(t.slug), index("businesses_owner_idx").on(t.ownerId)],
);

export const menuItems = mysqlTable(
  "menu_items",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    nameKn: varchar("nameKn", { length: 200 }),
    description: varchar("description", { length: 300 }),
    /** Price in whole rupees, taken verbatim from the owner. */
    price: int("price").notNull(),
    category: varchar("category", { length: 60 }).notNull().default("Drinks"),
    isHighlight: boolean("isHighlight").notNull().default(false),
    position: int("position").notNull().default(0),
  },
  (t) => [index("menu_business_idx").on(t.businessId)],
);

export const mediaAssets = mysqlTable(
  "media_assets",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    storageKey: varchar("storageKey", { length: 512 }).notNull(),
    caption: varchar("caption", { length: 200 }),
    captionKn: varchar("captionKn", { length: 300 }),
    kind: mysqlEnum("kind", ["upload", "generated"]).notNull().default("upload"),
    approved: boolean("approved").notNull().default(false),
    isHero: boolean("isHero").notNull().default(false),
    position: int("position").notNull().default(0),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [index("media_business_idx").on(t.businessId)],
);

/** AI-generated copy, always a draft until the owner approves it. */
export const contentDrafts = mysqlTable(
  "content_drafts",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    kind: mysqlEnum("kind", ["storefront", "promo", "translation", "reply"]).notNull(),
    language: mysqlEnum("language", ["en", "kn"]).notNull().default("en"),
    title: varchar("title", { length: 200 }),
    payload: json("payload").$type<ContentPayload>().notNull(),
    claims: json("claims").$type<string[]>().notNull(),
    status: mysqlEnum("status", ["draft", "approved", "needs_review"]).notNull().default("draft"),
    sourceId: int("sourceId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [index("content_business_kind_idx").on(t.businessId, t.kind, t.language)],
);

export const leads = mysqlTable(
  "leads",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    email: varchar("email", { length: 320 }),
    message: text("message").notNull(),
    language: mysqlEnum("language", ["en", "kn"]).notNull().default("en"),
    category: varchar("category", { length: 60 }),
    categoryReason: varchar("categoryReason", { length: 400 }),
    draftReply: text("draftReply"),
    status: mysqlEnum("status", ["new", "awaiting_approval", "approved", "closed"]).notNull().default("new"),
    reminderDueAt: timestamp("reminderDueAt"),
    reminderNote: varchar("reminderNote", { length: 400 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [index("leads_business_idx").on(t.businessId, t.status)],
);

export type WorkflowNodeType = "trigger" | "condition" | "ai" | "action" | "approval" | "failure";

export type WorkflowNodeData = {
  type: WorkflowNodeType;
  label: string;
  description?: string;
  /** Free-form parameters shown in the inspector. */
  params: Record<string, string>;
  /** For action nodes: the connector this action needs (email, whatsapp, sheets) or "in_app". */
  connector?: "in_app" | "email" | "whatsapp" | "sheets";
};

export type WorkflowNode = {
  id: string;
  type: WorkflowNodeType;
  position: { x: number; y: number };
  data: WorkflowNodeData;
};

export type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
  kind?: "default" | "failure" | "success" | "no";
};

export const workflows = mysqlTable(
  "workflows",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", [
      "draft",
      "test",
      "needs_connection",
      "live",
      "paused",
      "error",
    ])
      .notNull()
      .default("draft"),
    nodes: json("nodes").$type<WorkflowNode[]>().notNull(),
    edges: json("edges").$type<WorkflowEdge[]>().notNull(),
    /** Answers to the six automation-needs questions. */
    request: json("request").$type<AutomationRequest>().notNull(),
    aiSummary: text("aiSummary"),
    missingDetails: json("missingDetails").$type<string[]>(),
    followUpQuestion: text("followUpQuestion"),
    requirements: json("requirements").$type<string[]>(),
    frequencyPerMonth: int("frequencyPerMonth").notNull().default(0),
    minutesPerTask: int("minutesPerTask").notNull().default(0),
    isDefault: boolean("isDefault").notNull().default(false),
    lastTestedAt: timestamp("lastTestedAt"),
    lastRunAt: timestamp("lastRunAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [index("workflows_business_idx").on(t.businessId)],
);

export type RunStep = {
  nodeId: string;
  label: string;
  type: WorkflowNodeType;
  status: "success" | "skipped" | "failed" | "waiting" | "needs_connection";
  input?: string;
  output?: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  note?: string;
};

export const workflowRuns = mysqlTable(
  "workflow_runs",
  {
    id: int("id").autoincrement().primaryKey(),
    workflowId: int("workflowId").notNull(),
    businessId: int("businessId").notNull(),
    leadId: int("leadId"),
    trigger: mysqlEnum("trigger", ["enquiry", "test", "manual"]).notNull(),
    status: mysqlEnum("status", ["running", "success", "failed", "awaiting_approval", "needs_connection"])
      .notNull()
      .default("running"),
    dedupeKey: varchar("dedupeKey", { length: 160 }).notNull(),
    steps: json("steps").$type<RunStep[]>().notNull(),
    result: text("result"),
    startedAt: timestamp("startedAt").defaultNow().notNull(),
    finishedAt: timestamp("finishedAt"),
  },
  (t) => [
    uniqueIndex("runs_dedupe_idx").on(t.dedupeKey),
    index("runs_workflow_idx").on(t.workflowId),
    index("runs_business_idx").on(t.businessId),
  ],
);

export const promoVideos = mysqlTable(
  "promo_videos",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    language: mysqlEnum("language", ["en", "kn"]).notNull().default("en"),
    storageKey: varchar("storageKey", { length: 512 }).notNull().default(""),
    mimeType: varchar("mimeType", { length: 60 }).notNull().default("video/mp4"),
    durationSeconds: int("durationSeconds").notNull().default(30),
    width: int("width").notNull().default(720),
    height: int("height").notNull().default(1280),
    storyboard: json("storyboard").$type<StoryboardScene[]>().notNull(),
    /** Soundtrack bed mixed into the MP4 (warm | upbeat | calm | none). */
    audioTrack: varchar("audioTrack", { length: 20 }).notNull().default("warm"),
    status: mysqlEnum("status", ["rendering", "ready", "failed"]).notNull().default("ready"),
    error: text("error"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [index("promo_business_idx").on(t.businessId, t.language)],
);

/** External connectors. Nothing is connected in this build, and the UI must say so. */
export const connections = mysqlTable(
  "connections",
  {
    id: int("id").autoincrement().primaryKey(),
    businessId: int("businessId").notNull(),
    provider: mysqlEnum("provider", ["email", "whatsapp", "sheets"]).notNull(),
    status: mysqlEnum("status", ["not_connected", "connected"]).notNull().default("not_connected"),
    label: varchar("label", { length: 160 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("connections_unique_idx").on(t.businessId, t.provider)],
);

export const seedMeta = mysqlTable("seed_meta", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/* ------------------------------------------------------------------ types */

export type BusinessHour = { day: string; closed: boolean; open: string; close: string };

export type ContentPayload = {
  headline?: string;
  subhead?: string;
  about?: string;
  highlights?: string[];
  menuIntro?: string;
  promoCaptions?: { title: string; body: string }[];
  closing?: string;
  translationOf?: string;
};

export type AutomationRequest = {
  repetitiveTask: string;
  startEvent: string;
  currentSteps: string;
  tools: string;
  approvals: string;
  onFailure: string;
  frequencyPerMonth?: number;
  minutesPerTask?: number;
  followUpAnswer?: string;
};

export type StoryboardScene = {
  index: number;
  seconds: number;
  title: string;
  caption: string;
  photo: string | null;
  kind: "hero" | "menu" | "detail" | "contact";
};

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Business = typeof businesses.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type ContentDraft = typeof contentDrafts.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Workflow = typeof workflows.$inferSelect;
export type WorkflowRun = typeof workflowRuns.$inferSelect;
export type PromoVideo = typeof promoVideos.$inferSelect;
export type Connection = typeof connections.$inferSelect;
