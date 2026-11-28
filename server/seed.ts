import { eq } from "drizzle-orm";
import { getDb } from "./db";
import {
  businesses,
  contentDrafts,
  connections,
  mediaAssets,
  menuItems,
  seedMeta,
  users,
  workflows,
  type AutomationRequest,
  type WorkflowEdge,
  type WorkflowNode,
} from "../drizzle/schema";
import * as businessRepo from "./repos/business";
import * as leadsRepo from "./repos/leads";
import * as runsRepo from "./repos/workflows";
import * as workflowsRepo from "./repos/workflows";
import { ensureLeadRescue, startRun } from "./workflows/service";

export const DEMO_OPEN_ID = "demo-owner";
export const DEMO_SLUG = "kaffa-co";
const SEED_KEY = "seed:v1";

const DEMO_PHOTOS = [
  { key: "async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-1.webp", caption: "Six tables and the morning window" },
  { key: "async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-2.webp", caption: "Filter coffee in the dabara" },
  { key: "async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-3.webp", caption: "Cardamom buns, out of the oven" },
  { key: "async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-4.webp", caption: "Cappuccino and a butter croissant" },
  { key: "async-images/Bt7Wva4eHkIPjsqF8EZpjo/image-5.webp", caption: "11th Main, before the shops open" },
];

const MENU = [
  { name: "Filter coffee", nameKn: "ಫಿಲ್ಟರ್ ಕಾಫಿ", price: 40, category: "Drinks", highlight: true, description: "Dabara and davara, brewed through the morning" },
  { name: "Masala chai", nameKn: "ಮಸಾಲೆ ಚಹಾ", price: 30, category: "Drinks", highlight: false, description: "" },
  { name: "Cappuccino", nameKn: "ಕ್ಯಾಪುಚಿನೋ", price: 160, category: "Drinks", highlight: false, description: "" },
  { name: "Cold coffee", nameKn: "ಕೋಲ್ಡ್ ಕಾಫಿ", price: 150, category: "Drinks", highlight: false, description: "" },
  { name: "Masala dosa", nameKn: "ಮಸಾಲೆ ದೋಸೆ", price: 90, category: "Kitchen", highlight: true, description: "Served from 7:30 until the batter runs out" },
  { name: "Cardamom bun", nameKn: "ಎಲಕ್ಕಿ ಬನ್", price: 110, category: "Bakery", highlight: true, description: "Small batch, out of the oven around 10" },
  { name: "Butter croissant", nameKn: "ಬೆಣ್ಣೆ ಕ್ರಾಸಾಂಟ್", price: 120, category: "Bakery", highlight: false, description: "" },
  { name: "Banana bread (slice)", nameKn: "ಬಾಳೆಹಣ್ಣಿನ ಬ್ರೆಡ್", price: 90, category: "Bakery", highlight: false, description: "" },
];

const EN_COPY = {
  headline: "Filter coffee, slow mornings, Jayanagar.",
  subhead: "A six-table café on 11th Main, open from 7:30 every morning except Sunday.",
  about:
    "Kaffa & Co. is a small café on 11th Main in Jayanagar 4th Block. Mornings start with South Indian filter coffee, masala dosa and chai. The oven runs through the day with cardamom buns, butter croissants and banana bread, baked in small batches. There are six tables inside, a few on the pavement, and a counter for takeaway. Prices are the same at the counter and at the table.",
  highlights: ["Filter coffee, ₹40", "Masala dosa from 7:30", "Buns out of the oven at 10"],
  menuIntro: "Brewed and baked in-house, priced as on our board.",
  closing: "Walk in before 9 for the quiet hour.",
};

const KN_COPY = {
  headline: "ಫಿಲ್ಟರ್ ಕಾಫಿ, ನಿಧಾನ ಬೆಳಗು, ಜಯನಗರ.",
  subhead: "11ನೇ ಮೆಯಿನ್‌ನಲ್ಲಿರುವ ಆರು ಮೇಜುಗಳ ಕೆಫೆ, ಭಾನುವಾರ ಹೊರತುಪಡಿಸಿ ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ 7:30ಕ್ಕೆ ತೆರೆಯುತ್ತದೆ.",
  about:
    "ಕಾಫಾ & ಕಂ. ಜಯನಗರ 4ನೇ ಬ್ಲಾಕ್‌ನ 11ನೇ ಮೆಯಿನ್‌ನಲ್ಲಿರುವ ಸಣ್ಣ ಕೆಫೆ. ಬೆಳಗ್ಗೆ ದಕ್ಷಿಣ ಭಾರತೀಯ ಫಿಲ್ಟರ್ ಕಾಫಿ, ಮಸಾಲೆ ದೋಸೆ ಮತ್ತು ಚಹಾದೊಂದಿಗೆ ಆರಂಭವಾಗುತ್ತದೆ. ದಿನವಿಡೀ ಓವನ್‌ನಲ್ಲಿ ಎಲಕ್ಕಿ ಬನ್, ಬೆಣ್ಣೆ ಕ್ರಾಸಾಂಟ್ ಮತ್ತು ಬಾಳೆಹಣ್ಣಿನ ಬ್ರೆಡ್ ಸಣ್ಣ ಪ್ರಮಾಣದಲ್ಲಿ ತಯಾರಾಗುತ್ತವೆ. ಒಳಗೆ ಆರು ಮೇಜುಗಳು, ಹೊರಗೆ ಕೆಲವು, ಮತ್ತು ಪಾರ್ಸೆಲ್‌ಗೆ ಕೌಂಟರ್ ಇದೆ. ಬೆಲೆಗಳು ಕೌಂಟರ್ ಮತ್ತು ಮೇಜಿನಲ್ಲಿ ಒಂದೇ.",
  highlights: ["ಫಿಲ್ಟರ್ ಕಾಫಿ ₹40", "ಬೆಳಿಗ್ಗೆ 7:30ರಿಂದ ಮಸಾಲೆ ದೋಸೆ", "10ಕ್ಕೆ ಓವನ್‌ನಿಂದ ಬನ್‌ಗಳು"],
  menuIntro: "ನಮ್ಮಲ್ಲೇ ತಯಾರಾಗುವ ಕಾಫಿ ಮತ್ತು ಬೇಕ್‌ಗಳು, ಬೋರ್ಡ್‌ನಲ್ಲಿನ ಬೆಲೆಯಂತೆ.",
  closing: "ಶಾಂತವಾದ ಸಮಯಕ್ಕಾಗಿ 9 ಗಂಟೆಯ ಮೊದಲು ಬನ್ನಿ.",
};

const EN_CAPTIONS = [
  { title: "Kaffa & Co.", body: "Jayanagar 4th Block" },
  { title: "Filter coffee", body: "₹40, brewed all morning" },
  { title: "Masala dosa", body: "₹90, from 7:30" },
  { title: "Cardamom bun", body: "₹110, out of the oven at 10" },
  { title: "Six tables, 11th Main", body: "Open 7:30–21:00, Mon–Sat" },
  { title: "Come by", body: "WhatsApp +91 98450 12345" },
];

const KN_CAPTIONS = [
  { title: "ಕಾಫಾ & ಕಂ.", body: "ಜಯನಗರ 4ನೇ ಬ್ಲಾಕ್" },
  { title: "ಫಿಲ್ಟರ್ ಕಾಫಿ", body: "₹40, ಬೆಳಗ್ಗೆ ಇಡೀ" },
  { title: "ಮಸಾಲೆ ದೋಸೆ", body: "₹90, 7:30ರಿಂದ" },
  { title: "ಎಲಕ್ಕಿ ಬನ್", body: "₹110, 10ಕ್ಕೆ ಓವನ್‌ನಿಂದ" },
  { title: "ಆರು ಮೇಜು, 11ನೇ ಮೆಯಿನ್", body: "ಸೋಮ–ಶನಿ 7:30–21:00" },
  { title: "ಬನ್ನಿ", body: "ವಾಟ್ಸಾಪ್ +91 98450 12345" },
];

const HOURS = [
  { day: "Mon", closed: false, open: "07:30", close: "21:00" },
  { day: "Tue", closed: false, open: "07:30", close: "21:00" },
  { day: "Wed", closed: false, open: "07:30", close: "21:00" },
  { day: "Thu", closed: false, open: "07:30", close: "21:00" },
  { day: "Fri", closed: false, open: "07:30", close: "21:00" },
  { day: "Sat", closed: false, open: "07:30", close: "21:00" },
  { day: "Sun", closed: false, open: "08:00", close: "14:00" },
];

const SECOND_REQUEST: AutomationRequest = {
  repetitiveTask:
    "Every Friday I write the weekend pre-order list for cakes and buns and send it to my kitchen helper.",
  startEvent: "Every Friday at 6pm.",
  currentSteps: "Read WhatsApp orders from the week, type them into a note, and send the note to the kitchen.",
  tools: "WhatsApp and a notebook.",
  approvals: "I want to check the list before it reaches the kitchen.",
  onFailure: "Tell me in the dashboard so I can send it by hand.",
  frequencyPerMonth: 4,
  minutesPerTask: 25,
};

function secondWorkflowGraph(): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const nodes: WorkflowNode[] = [
    {
      id: "s1",
      type: "trigger",
      position: { x: 60, y: 0 },
      data: { type: "trigger", label: "Every Friday, 6pm", description: "Schedule trigger — runs weekly on Friday evening.", params: { event: "Schedule", schedule: "Fri 18:00" } },
    },
    {
      id: "s2",
      type: "ai",
      position: { x: 60, y: 170 },
      data: { type: "ai", label: "Summarise the week's orders", description: "Collects this week's pre-order messages into one list.", params: { task: "generate", description: "List every pre-order from this week with quantities." } },
    },
    {
      id: "s3",
      type: "approval",
      position: { x: 60, y: 340 },
      data: { type: "approval", label: "Owner checks the list", description: "Pauses until the owner approves the list.", params: { approver: "Owner" } },
    },
    {
      id: "s4",
      type: "action",
      position: { x: 60, y: 510 },
      data: { type: "action", label: "Email the list to the kitchen", description: "Sends the approved list to the kitchen inbox.", params: { action: "send" }, connector: "email" },
    },
    {
      id: "s5",
      type: "failure",
      position: { x: 470, y: 170 },
      data: { type: "failure", label: "Alert the owner", description: "Dashboard alert if the email cannot be sent.", params: { action: "notify_owner" } },
    },
  ];
  const edges: WorkflowEdge[] = [
    { id: "se1", source: "s1", target: "s2", kind: "default" },
    { id: "se2", source: "s2", target: "s3", kind: "default" },
    { id: "se3", source: "s3", target: "s4", kind: "default" },
    { id: "se4", source: "s4", target: "s5", label: "on failure", kind: "failure" },
  ];
  return { nodes, edges };
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeed() {
  if (!seedPromise) {
    seedPromise = runSeed().catch(error => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

async function runSeed() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available for seeding");

  const done = await db.select().from(seedMeta).where(eq(seedMeta.key, SEED_KEY)).limit(1);
  if (done.length > 0) {
    await seedExtraSamples(db);
    return;
  }

  console.log("[seed] Seeding the Kaffa & Co. demo café");

  const demoUser = {
    openId: DEMO_OPEN_ID,
    name: "Meera Rao (demo)",
    email: "demo@locallaunch.in",
    loginMethod: "demo",
  };
  await db.insert(users).values(demoUser).onDuplicateKeyUpdate({ set: { name: demoUser.name } });
  const [owner] = await db.select().from(users).where(eq(users.openId, DEMO_OPEN_ID)).limit(1);
  if (!owner) throw new Error("Demo user could not be created");

  const existing = await businessRepo.getBusinessByOwner(owner.id);
  let businessId: number;
  if (existing) {
    businessId = existing.id;
  } else {
    businessId = await businessRepo.createBusiness(
      owner.id,
      {
        name: "Kaffa & Co.",
        type: "cafe",
        tagline: "Filter coffee, slow mornings, Jayanagar.",
        description:
          "A small neighbourhood café on 11th Main. South Indian filter coffee, masala dosa and chai through the morning; cardamom buns, butter croissants and banana bread baked in small batches every day. Six tables inside, a few on the pavement, and a counter for takeaway.",
        neighborhood: "Jayanagar 4th Block",
        address: "112, 11th Main Road, Jayanagar 4th Block, Bengaluru 560011",
        hours: HOURS,
        phone: "+91 98450 12345",
        whatsapp: "+91 98450 12345",
        language: "en",
      },
      DEMO_SLUG,
      true,
    );
  }

  await db
    .update(businesses)
    .set({ status: "published", publishedAt: new Date(), isSample: true, slug: DEMO_SLUG })
    .where(eq(businesses.id, businessId));

  const existingMenu = await businessRepo.listMenu(businessId);
  if (existingMenu.length === 0) {
    await businessRepo.replaceMenu(
      businessId,
      MENU.map(m => ({ name: m.name, nameKn: m.nameKn, description: m.description, price: m.price, category: m.category, isHighlight: m.highlight })),
    );
  }

  const existingMedia = await businessRepo.listMedia(businessId);
  if (existingMedia.length === 0) {
    for (let i = 0; i < DEMO_PHOTOS.length; i += 1) {
      const id = await businessRepo.addMedia(businessId, DEMO_PHOTOS[i].key, DEMO_PHOTOS[i].caption, i, "generated");
      await businessRepo.updateMedia(businessId, id, { approved: true });
      if (i === 0) await businessRepo.setHeroPhoto(businessId, id);
    }
  }

  await db.insert(connections).values([
    { businessId, provider: "email", status: "not_connected" },
    { businessId, provider: "whatsapp", status: "not_connected" },
    { businessId, provider: "sheets", status: "not_connected" },
  ]).onDuplicateKeyUpdate({ set: { status: "not_connected" } });

  const existingDrafts = await db.select().from(contentDrafts).where(eq(contentDrafts.businessId, businessId)).limit(1);
  if (existingDrafts.length === 0) {
    const approvedAt = new Date();
    await db.insert(contentDrafts).values([
      {
        businessId,
        kind: "storefront",
        language: "en",
        title: "Kaffa & Co. — English storefront copy",
        payload: EN_COPY,
        claims: [],
        status: "approved",
        createdAt: approvedAt,
      },
      {
        businessId,
        kind: "storefront",
        language: "kn",
        title: "Kaffa & Co. — Kannada storefront copy",
        payload: KN_COPY,
        claims: [],
        status: "approved",
        createdAt: approvedAt,
      },
      {
        businessId,
        kind: "promo",
        language: "en",
        title: "Kaffa & Co. — English promo captions",
        payload: { promoCaptions: EN_CAPTIONS },
        claims: [],
        status: "approved",
        createdAt: approvedAt,
      },
      {
        businessId,
        kind: "promo",
        language: "kn",
        title: "Kaffa & Co. — Kannada promo captions",
        payload: { promoCaptions: KN_CAPTIONS },
        claims: [],
        status: "approved",
        createdAt: approvedAt,
      },
    ]);
  }

  const leadRescue = await ensureLeadRescue(businessId, "cafe");
  const menu = await businessRepo.listMenu(businessId);
  const conns = await businessRepo.listConnections(businessId);

  const existingRuns = await runsRepo.listRuns(leadRescue.id, 1);
  if (existingRuns.length === 0) {
    try {
      await startRun({
        workflow: leadRescue,
        business: { ...(await businessRepo.getBusinessById(businessId))! },
        menu,
        lead: {
          id: null,
          name: "Dry test enquiry",
          phone: null,
          email: null,
          message: "Hi, is your filter coffee available in the evening? And how much is a cardamom bun?",
          language: "en",
        },
        trigger: "test",
        connections: conns,
        dedupeKey: `wf${leadRescue.id}:test:seed`,
      });
    } catch (error) {
      console.warn("[seed] Dry test could not run now:", error instanceof Error ? error.message : error);
    }
  }

  const existingLeads = await leadsRepo.listLeads(businessId);
  if (existingLeads.length === 0) {
    const business = (await businessRepo.getBusinessById(businessId))!;
    const leadId = await leadsRepo.createLead({
      businessId,
      name: "Ananya Sharma",
      phone: "+91 99001 22334",
      email: null,
      message:
        "Hello! We are four people hoping to sit down on Sunday around 10am. Do you take tables then, and is the banana bread usually available? Also how much is the masala dosa?",
      language: "en",
    });
    const lead = await leadsRepo.getLead(businessId, leadId);
    const fresh = (await workflowsRepo.getWorkflow(businessId, leadRescue.id)) ?? leadRescue;
    if (lead) {
      try {
        await startRun({
          workflow: { ...fresh, status: "live" },
          business,
          menu,
          lead: { id: lead.id, name: lead.name, phone: lead.phone, email: lead.email, message: lead.message, language: lead.language },
          trigger: "enquiry",
          connections: conns,
          dedupeKey: `wf${fresh.id}:lead${lead.id}:enquiry`,
        });
      } catch (error) {
        console.warn("[seed] Sample enquiry could not run through Lead Rescue:", error instanceof Error ? error.message : error);
      }
    }
  }

  const existingSecond = await db.select().from(workflows).where(eq(workflows.name, "Weekend pre-order list")).limit(1);
  if (existingSecond.length === 0) {
    const graph = secondWorkflowGraph();
    await workflowsRepo.createWorkflow({
      businessId,
      name: "Weekend pre-order list",
      description: "Collects the week's cake and bun pre-orders every Friday and emails the list to the kitchen after your approval.",
      request: SECOND_REQUEST,
      nodes: graph.nodes,
      edges: graph.edges,
      status: "needs_connection",
      requirements: ["Connect an email inbox that can send to the kitchen."],
      frequencyPerMonth: SECOND_REQUEST.frequencyPerMonth,
      minutesPerTask: SECOND_REQUEST.minutesPerTask,
    });
  }

  const refreshed = (await workflowsRepo.getWorkflow(businessId, leadRescue.id)) ?? leadRescue;
  const successfulTest = await runsRepo.lastSuccessfulTest(leadRescue.id);
  await workflowsRepo.updateWorkflow(businessId, leadRescue.id, {
    status: successfulTest ? "live" : refreshed.status === "needs_connection" ? "needs_connection" : "draft",
    lastTestedAt: successfulTest?.finishedAt ?? null,
  });

  await db.insert(seedMeta).values({ key: SEED_KEY, value: new Date().toISOString() });
  console.log("[seed] Demo café ready at /s/kaffa-co");
  await seedExtraSamples(db);
}

/* ------------------------------------------------- other verticals */

type SampleBusiness = {
  key: string;
  owner: { openId: string; name: string; email: string };
  slug: string;
  profile: Parameters<typeof businessRepo.createBusiness>[1];
  menu: { name: string; price: number; category: string; highlight: boolean; description: string }[];
  photos: { key: string; caption: string }[];
  copy: {
    headline: string;
    subhead: string;
    about: string;
    highlights: string[];
    menuIntro: string;
    closing: string;
  };
  captions: { title: string; body: string }[];
  sampleLead: { name: string; phone: string; message: string };
};

const GYM: SampleBusiness = {
  key: "seed:gym:v1",
  owner: { openId: "demo-gym-owner", name: "Arjun Menon (sample)", email: "gym@locallaunch.in" },
  slug: "iron-yard-fitness",
  profile: {
    name: "Iron Yard Fitness",
    type: "gym",
    tagline: "Strength for real life, in Indiranagar.",
    description:
      "A small strength and conditioning studio on 12th Main, Indiranagar. Two squat racks, a full dumbbell wall and a turf strip for sled work. Group classes run morning and evening; personal training is by appointment. Memberships are monthly or quarterly, with no joining fee.",
    neighborhood: "Indiranagar",
    address: "418, 12th Main Road, Indiranagar 2nd Stage, Bengaluru 560038",
    hours: [
      { day: "Mon", closed: false, open: "05:30", close: "22:00" },
      { day: "Tue", closed: false, open: "05:30", close: "22:00" },
      { day: "Wed", closed: false, open: "05:30", close: "22:00" },
      { day: "Thu", closed: false, open: "05:30", close: "22:00" },
      { day: "Fri", closed: false, open: "05:30", close: "22:00" },
      { day: "Sat", closed: false, open: "06:00", close: "20:00" },
      { day: "Sun", closed: true, open: "07:00", close: "13:00" },
    ],
    phone: "+91 98860 44521",
    whatsapp: "+91 98860 44521",
    language: "en",
  },
  menu: [
    { name: "Monthly membership", price: 2500, category: "Memberships", highlight: true, description: "Full gym access, no joining fee" },
    { name: "Quarterly membership", price: 6500, category: "Memberships", highlight: false, description: "" },
    { name: "Annual membership", price: 22000, category: "Memberships", highlight: false, description: "" },
    { name: "Group HIIT class (drop-in)", price: 400, category: "Classes", highlight: true, description: "45 minutes, max 10 people" },
    { name: "Strength foundations course (8 sessions)", price: 3500, category: "Classes", highlight: true, description: "Squat, hinge, press, pull — coached in pairs" },
    { name: "Personal training (4 sessions)", price: 4000, category: "Personal training", highlight: false, description: "" },
  ],
  photos: [
    { key: "async-images/Tw3UDjX7JksIHV0dLjCKeE/image-1.webp", caption: "The rack floor, before the 6am class" },
    { key: "async-images/Tw3UDjX7JksIHV0dLjCKeE/image-2.webp", caption: "Kettlebell squats in the evening class" },
    { key: "async-images/Tw3UDjX7JksIHV0dLjCKeE/image-3.webp", caption: "Chalk, steel and a chalked bar" },
  ],
  copy: {
    headline: "Strength for real life, in Indiranagar.",
    subhead: "A small strength studio on 12th Main with coached classes every morning and evening.",
    about:
      "Iron Yard is a strength and conditioning studio on 12th Main in Indiranagar. There are two squat racks, a wall of dumbbells and a turf strip for sled work. Group classes are capped at ten people so everyone gets coached. Memberships are monthly or quarterly with no joining fee, and personal training is by appointment.",
    highlights: ["Monthly membership ₹2,500", "Drop-in class ₹400", "Classes capped at 10 people"],
    menuIntro: "Memberships, classes and coaching, priced as listed.",
    closing: "Walk in for a class, or message us to book a trial.",
  },
  captions: [
    { title: "Iron Yard Fitness", body: "Strength studio, Indiranagar" },
    { title: "Monthly membership", body: "₹2,500, no joining fee" },
    { title: "Group HIIT class", body: "₹400 drop-in, 45 minutes" },
    { title: "Strength foundations", body: "₹3,500 for 8 sessions" },
    { title: "Classes capped at ten", body: "Open 05:30–22:00, Mon–Sat" },
    { title: "Book a trial", body: "WhatsApp +91 98860 44521" },
  ],
  sampleLead: {
    name: "Rohit Kulkarni",
    phone: "+91 97410 88210",
    message: "Hi, I want to join for three months. What does the quarterly membership cost, and can I try a HIIT class before paying?",
  },
};

const COACHING: SampleBusiness = {
  key: "seed:coaching:v1",
  owner: { openId: "demo-coaching-owner", name: "Lakshmi Iyer (sample)", email: "coaching@locallaunch.in" },
  slug: "scholar-academy",
  profile: {
    name: "Scholar Academy",
    type: "coaching",
    tagline: "Small batches, steady progress, Malleshwaram.",
    description:
      "A neighbourhood coaching centre near Mantri Mall, Malleshwaram, running maths and science batches for classes 8 to 12 and NEET foundation. Batches are capped at fifteen students. Fees are monthly, and every student can attend one demo class before joining.",
    neighborhood: "Malleshwaram",
    address: "27, 8th Cross, Malleshwaram, Bengaluru 560003",
    hours: [
      { day: "Mon", closed: false, open: "15:00", close: "20:30" },
      { day: "Tue", closed: false, open: "15:00", close: "20:30" },
      { day: "Wed", closed: false, open: "15:00", close: "20:30" },
      { day: "Thu", closed: false, open: "15:00", close: "20:30" },
      { day: "Fri", closed: false, open: "15:00", close: "20:30" },
      { day: "Sat", closed: false, open: "08:00", close: "17:00" },
      { day: "Sun", closed: true, open: "09:00", close: "12:00" },
    ],
    phone: "+91 98450 77310",
    whatsapp: "+91 98450 77310",
    language: "en",
  },
  menu: [
    { name: "Class 8–10 maths batch", price: 3500, category: "School", highlight: true, description: "Per month, three classes a week" },
    { name: "Class 8–10 science batch", price: 3500, category: "School", highlight: false, description: "" },
    { name: "Class 11–12 physics batch", price: 4500, category: "PU & competitive", highlight: true, description: "Per month, includes weekly test" },
    { name: "Class 11–12 maths batch", price: 4500, category: "PU & competitive", highlight: false, description: "" },
    { name: "NEET foundation", price: 6000, category: "PU & competitive", highlight: true, description: "Per month, biology and chemistry" },
    { name: "Demo class", price: 100, category: "Trial", highlight: false, description: "Adjusted against the first month's fee" },
  ],
  photos: [
    { key: "async-images/FwXJg87ZPdX04hOvD8cdIo/image-1.webp", caption: "The classroom before the 4pm batch" },
    { key: "async-images/FwXJg87ZPdX04hOvD8cdIo/image-2.webp", caption: "Working through a problem on the board" },
    { key: "async-images/FwXJg87ZPdX04hOvD8cdIo/image-3.webp", caption: "Practice notebooks" },
  ],
  copy: {
    headline: "Small batches, steady progress, Malleshwaram.",
    subhead: "Maths and science batches for classes 8 to 12, capped at fifteen students.",
    about:
      "Scholar Academy runs maths and science batches for classes 8 to 12 and a NEET foundation course, near Mantri Mall in Malleshwaram. Each batch is capped at fifteen students, and every batch has a weekly test. Fees are paid monthly, and any student can sit one demo class before joining.",
    highlights: ["Maths batch ₹3,500 / month", "Physics batch ₹4,500 / month", "Batches capped at 15 students"],
    menuIntro: "Batches and fees, as listed at the centre.",
    closing: "Ask about a demo class for the batch you need.",
  },
  captions: [
    { title: "Scholar Academy", body: "Coaching centre, Malleshwaram" },
    { title: "Class 8–10 maths", body: "₹3,500 per month" },
    { title: "Class 11–12 physics", body: "₹4,500 per month" },
    { title: "NEET foundation", body: "₹6,000 per month" },
    { title: "Fifteen students per batch", body: "Open 15:00–20:30, Mon–Fri" },
    { title: "Try a demo class", body: "WhatsApp +91 98450 77310" },
  ],
  sampleLead: {
    name: "Priya Nagaraj",
    phone: "+91 90350 66142",
    message: "My daughter is in class 10. What are the maths batch timings on weekdays, and what is the monthly fee?",
  },
};

async function seedSample(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, sample: SampleBusiness) {
  const done = await db.select().from(seedMeta).where(eq(seedMeta.key, sample.key)).limit(1);
  if (done.length > 0) return;

  await db.insert(users).values({ ...sample.owner, loginMethod: "demo", role: "user" }).onDuplicateKeyUpdate({ set: { name: sample.owner.name } });
  const [owner] = await db.select().from(users).where(eq(users.openId, sample.owner.openId)).limit(1);
  if (!owner) return;

  let business = await businessRepo.getBusinessByOwner(owner.id);
  if (!business) {
    const id = await businessRepo.createBusiness(owner.id, sample.profile, sample.slug, true);
    business = (await businessRepo.getBusinessById(id))!;
  }
  const businessId = business.id;
  await db
    .update(businesses)
    .set({ status: "published", publishedAt: new Date(), isSample: true, type: sample.profile.type })
    .where(eq(businesses.id, businessId));

  if ((await businessRepo.listMenu(businessId)).length === 0) {
    await businessRepo.replaceMenu(
      businessId,
      sample.menu.map(m => ({ name: m.name, description: m.description, price: m.price, category: m.category, isHighlight: m.highlight })),
    );
  }

  if ((await businessRepo.listMedia(businessId)).length === 0) {
    for (let i = 0; i < sample.photos.length; i += 1) {
      const id = await businessRepo.addMedia(businessId, sample.photos[i].key, sample.photos[i].caption, i, "generated");
      await businessRepo.updateMedia(businessId, id, { approved: true });
      if (i === 0) await businessRepo.setHeroPhoto(businessId, id);
    }
  }

  if ((await db.select().from(contentDrafts).where(eq(contentDrafts.businessId, businessId)).limit(1)).length === 0) {
    await db.insert(contentDrafts).values([
      { businessId, kind: "storefront", language: "en", title: `${sample.profile.name} — English storefront copy`, payload: sample.copy, claims: [], status: "approved" },
      { businessId, kind: "promo", language: "en", title: `${sample.profile.name} — English promo captions`, payload: { promoCaptions: sample.captions }, claims: [], status: "approved" },
    ]);
  }

  await ensureLeadRescue(businessId, sample.profile.type);

  if ((await leadsRepo.listLeads(businessId)).length === 0) {
    await leadsRepo.createLead({
      businessId,
      name: sample.sampleLead.name,
      phone: sample.sampleLead.phone,
      email: null,
      message: sample.sampleLead.message,
      language: "en",
    });
  }

  await db.insert(seedMeta).values({ key: sample.key, value: new Date().toISOString() });
  console.log(`[seed] Sample ${sample.profile.type} ready at /s/${sample.slug}`);
}

/** Gives the demo owner platform-admin rights and adds gym + coaching samples. */
async function seedExtraSamples(db: NonNullable<Awaited<ReturnType<typeof getDb>>>) {
  await db.update(users).set({ role: "admin" }).where(eq(users.openId, DEMO_OPEN_ID));
  await seedSample(db, GYM);
  await seedSample(db, COACHING);
}

/** Removes only the seed marker so a later boot can re-run seeding (used in development). */
export async function resetSeedMarker() {
  const db = await getDb();
  if (!db) return;
  await db.delete(seedMeta).where(eq(seedMeta.key, SEED_KEY));
  seedPromise = null;
}

export const seedTables = { businesses, menuItems, mediaAssets };
