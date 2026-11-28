import { z } from "zod";

/* --------------------------------------------------------------- constants */

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export const DEFAULT_HOURS = DAYS.map(day => ({
  day,
  closed: day === "Sun" ? false : false,
  open: "08:00",
  close: "21:00",
}));

/**
 * Vertical-specific language. The product is business-agnostic: the storefront, promo and
 * AI copy all use these labels instead of hard-coding café wording.
 */
export type VerticalKey = "cafe" | "bakery" | "restaurant" | "gym" | "coaching" | "salon";

export type Vertical = {
  label: string;
  plural: string;
  /** What the priced list is called: "Menu", "Classes & pricing", "Courses & fees". */
  offering: { en: string; kn: string };
  /** One line above the priced list. */
  offeringIntro: { en: string; kn: string };
  highlights: { en: string; kn: string };
  enquiryHint: { en: string; kn: string };
  priceLabel: string;
  categories: string[];
  defaultTrack: "warm" | "upbeat" | "calm";
};

export const VERTICALS: Record<VerticalKey, Vertical> = {
  cafe: {
    label: "Café",
    plural: "cafés",
    offering: { en: "Menu", kn: "ಮೆನು" },
    offeringIntro: { en: "Brewed and baked in-house", kn: "ನಮ್ಮದೇ ರುಚಿಯಲ್ಲಿ ತಯಾರಿಸಲಾಗಿದೆ" },
    highlights: { en: "What people come back for", kn: "ಜನರು ಮತ್ತೆ ಬರುವ ಕಾರಣ" },
    enquiryHint: {
      en: "Questions about the menu or a table? Leave a note and we will reply.",
      kn: "ಮೆನು ಅಥವಾ ಟೇಬಲ್ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಇದೆಯೇ? ಬರೆಯಿರಿ, ನಾವು ಉತ್ತರಿಸುತ್ತೇವೆ.",
    },
    priceLabel: "Price",
    categories: ["Menu question", "Booking request", "Catering enquiry", "General enquiry"],
    defaultTrack: "warm",
  },
  bakery: {
    label: "Bakery",
    plural: "bakeries",
    offering: { en: "Menu", kn: "ಮೆನು" },
    offeringIntro: { en: "Baked fresh every morning", kn: "ಪ್ರತಿ ಬೆಳಗ್ಗೆ ತಾಜಾ ತಯಾರಿ" },
    highlights: { en: "Fresh from the oven", kn: "ಒಲೆಯಿಂದ ತಾಜಾ" },
    enquiryHint: {
      en: "Ordering a cake or a box of pastries? Tell us what you need.",
      kn: "ಕೇಕ್ ಅಥವಾ ಪೇಸ್ಟ್ರಿ ಆರ್ಡರ್ ಮಾಡಬೇಕೇ? ನಿಮ್ಮ ಅಗತ್ಯ ತಿಳಿಸಿ.",
    },
    priceLabel: "Price",
    categories: ["Menu question", "Custom order", "Catering enquiry", "General enquiry"],
    defaultTrack: "warm",
  },
  restaurant: {
    label: "Restaurant",
    plural: "restaurants",
    offering: { en: "Menu", kn: "ಮೆನು" },
    offeringIntro: { en: "Cooked to order, every day", kn: "ಪ್ರತಿದಿನ ತಾಜಾ ತಯಾರಿ" },
    highlights: { en: "Dishes people order again", kn: "ಜನರು ಮತ್ತೆ ಆರ್ಡರ್ ಮಾಡುವ ತಿಂಡಿ" },
    enquiryHint: {
      en: "Planning a meal or a small party? Leave a note and we will reply.",
      kn: "ಊಟ ಅಥವಾ ಸಣ್ಣ ಕಾರ್ಯಕ್ರಮ ಯೋಜನೆ? ಬರೆಯಿರಿ, ನಾವು ಉತ್ತರಿಸುತ್ತೇವೆ.",
    },
    priceLabel: "Price",
    categories: ["Menu question", "Table booking", "Party enquiry", "General enquiry"],
    defaultTrack: "warm",
  },
  gym: {
    label: "Gym / fitness studio",
    plural: "gyms",
    offering: { en: "Classes & pricing", kn: "ತರಗತಿಗಳು ಮತ್ತು ದರ" },
    offeringIntro: { en: "Small-group classes, every day", kn: "ಪ್ರತಿದಿನ ಸಣ್ಣ ಗುಂಪು ತರಗತಿಗಳು" },
    highlights: { en: "Why people train here", kn: "ಇಲ್ಲಿ ತರಬೇತಿ ಪಡೆಯುವ ಕಾರಣ" },
    enquiryHint: {
      en: "Thinking about a trial class or a membership? Tell us your goal and we will reply.",
      kn: "ಟ್ರಯಲ್ ತರಗತಿ ಅಥವಾ ಸದಸ್ಯತ್ವ ಬಗ್ಗೆ ಯೋಚಿಸುತ್ತಿದ್ದೀರಾ? ನಿಮ್ಮ ಗುರಿ ತಿಳಿಸಿ.",
    },
    priceLabel: "Fee",
    categories: ["Membership enquiry", "Trial class booking", "Personal training", "General enquiry"],
    defaultTrack: "upbeat",
  },
  coaching: {
    label: "Coaching centre",
    plural: "coaching centres",
    offering: { en: "Courses & fees", kn: "ಕೋರ್ಸ್‌ಗಳು ಮತ್ತು ಶುಲ್ಕ" },
    offeringIntro: { en: "Batches for every level", kn: "ಪ್ರತಿ ಹಂತಕ್ಕೂ ಬ್ಯಾಚ್‌ಗಳು" },
    highlights: { en: "What we teach", kn: "ನಾವು ಕಲಿಸುವ ವಿಷಯ" },
    enquiryHint: {
      en: "Ask about a batch, a demo class or the fee structure — we will reply with details.",
      kn: "ಬ್ಯಾಚ್, ಡೆಮೊ ತರಗತಿ ಅಥವಾ ಶುಲ್ಕದ ಬಗ್ಗೆ ಕೇಳಿ — ನಾವು ವಿವರ ನೀಡುತ್ತೇವೆ.",
    },
    priceLabel: "Fee",
    categories: ["Course enquiry", "Admission / demo class", "Fee structure", "General enquiry"],
    defaultTrack: "calm",
  },
  salon: {
    label: "Salon / spa",
    plural: "salons",
    offering: { en: "Services & prices", kn: "ಸೇವೆಗಳು ಮತ್ತು ದರ" },
    offeringIntro: { en: "Booked by appointment", kn: "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಮೂಲಕ" },
    highlights: { en: "Most-booked services", kn: "ಹೆಚ್ಚು ಕೇಳುವ ಸೇವೆಗಳು" },
    enquiryHint: {
      en: "Want an appointment or a price for a service? Leave a note and we will reply.",
      kn: "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಅಥವಾ ಸೇವೆಯ ದರ ಬೇಕೇ? ಬರೆಯಿರಿ, ನಾವು ಉತ್ತರಿಸುತ್ತೇವೆ.",
    },
    priceLabel: "Price",
    categories: ["Appointment request", "Service & pricing", "Bridal / event", "General enquiry"],
    defaultTrack: "warm",
  },
};

export const BUSINESS_TYPE_VALUES = Object.keys(VERTICALS) as [VerticalKey, ...VerticalKey[]];

export function verticalFor(type: string | null | undefined): Vertical {
  return VERTICALS[(type ?? "cafe") as VerticalKey] ?? VERTICALS.cafe;
}

export const BUSINESS_TYPES = (Object.keys(VERTICALS) as VerticalKey[]).map(value => ({
  value,
  label: VERTICALS[value].label,
}));

export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "kn", label: "ಕನ್ನಡ (Kannada)" },
] as const;

/* ------------------------------------------------------------------ inputs */

const phoneRegex = /^[+0-9][0-9\s-]{6,18}$/;

export const businessInputSchema = z.object({
  name: z.string().trim().min(2, "Business name needs at least 2 characters").max(160),
  type: z.enum(BUSINESS_TYPE_VALUES),
  tagline: z.string().trim().max(200).optional().or(z.literal("")),
  description: z.string().trim().min(20, "Describe your business in at least 20 characters").max(2000),
  neighborhood: z.string().trim().min(2, "Add your neighbourhood").max(160),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  hours: z
    .array(
      z.object({
        day: z.string().max(10),
        closed: z.boolean(),
        open: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour time like 08:30"),
        close: z.string().regex(/^\d{2}:\d{2}$/, "Use 24-hour time like 21:00"),
      }),
    )
    .length(7, "All seven days are required"),
  phone: z.string().trim().regex(phoneRegex, "Enter a valid phone number"),
  whatsapp: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid WhatsApp number (with country code)")
    .optional()
    .or(z.literal("")),
  language: z.enum(["en", "kn"]),
});

export type BusinessInput = z.infer<typeof businessInputSchema>;

export const menuItemSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Item name is required").max(160),
  nameKn: z.string().trim().max(200).optional().or(z.literal("")),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  price: z.number().int("Use whole rupees").min(1, "Price must be at least ₹1").max(100000),
  category: z.string().trim().min(1).max(60),
  isHighlight: z.boolean().default(false),
});

export type MenuItemInput = z.infer<typeof menuItemSchema>;

export const leadInputSchema = z.object({
  name: z.string().trim().min(2, "Please share your name").max(160),
  phone: z.string().trim().regex(phoneRegex, "Enter a valid phone number").optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(2000),
  language: z.enum(["en", "kn"]).default("en"),
});

export type LeadInput = z.infer<typeof leadInputSchema>;

export const automationRequestSchema = z.object({
  repetitiveTask: z.string().trim().min(10, "Describe the repetitive task").max(1200),
  startEvent: z.string().trim().min(5, "Describe what should start it").max(800),
  currentSteps: z.string().trim().min(10, "List the steps you take today").max(1500),
  tools: z.string().trim().max(800).default(""),
  approvals: z.string().trim().max(800).default(""),
  onFailure: z.string().trim().max(800).default(""),
  frequencyPerMonth: z.number().int().min(0).max(100000).default(0),
  minutesPerTask: z.number().int().min(0).max(1440).default(0),
});

export type AutomationRequestInput = z.infer<typeof automationRequestSchema>;

/* --------------------------------------------------------------- workflows */

export const NODE_META = {
  trigger: {
    label: "Trigger",
    hint: "What starts the workflow",
    tone: "clay",
    icon: "play",
  },
  condition: {
    label: "Condition",
    hint: "Routing or filtering rule",
    tone: "stone",
    icon: "git-branch",
  },
  ai: {
    label: "AI step",
    hint: "Classify, summarise or draft",
    tone: "sage",
    icon: "sparkles",
  },
  action: {
    label: "Action",
    hint: "In-app or connected-app action",
    tone: "ink",
    icon: "zap",
  },
  approval: {
    label: "Approval",
    hint: "Owner review before sending",
    tone: "gold",
    icon: "shield-check",
  },
  failure: {
    label: "Failure path",
    hint: "Retry, notify or hand off",
    tone: "rust",
    icon: "alert-triangle",
  },
} as const;

export const WORKFLOW_STATUS_META: Record<
  WorkflowStatus,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info"; description: string }
> = {
  draft: { label: "Draft", tone: "neutral", description: "Not tested yet. Run a dry test to unlock." },
  test: { label: "In test", tone: "info", description: "A dry test run is in progress." },
  needs_connection: {
    label: "Needs connection",
    tone: "warning",
    description: "An external action needs a connector before it can go live.",
  },
  live: { label: "Live", tone: "success", description: "Running automatically for new enquiries." },
  paused: { label: "Paused", tone: "neutral", description: "Enabled before, currently paused by the owner." },
  error: { label: "Error", tone: "danger", description: "The last run failed. Open the run log." },
};

export type WorkflowStatus = "draft" | "test" | "needs_connection" | "live" | "paused" | "error";

export const CONNECTOR_LABELS: Record<string, string> = {
  in_app: "Inside LocalLaunch",
  email: "Email inbox",
  whatsapp: "WhatsApp Business",
  sheets: "Google Sheets",
};

/** Original, royalty-free beds generated for LocalLaunch promos. */
export const AUDIO_TRACKS = {
  warm: {
    label: "Warm & acoustic",
    description: "Fingerpicked guitar, brushes and upright bass. Fits cafés, bakeries and salons.",
    file: "warm.mp3",
  },
  upbeat: {
    label: "Upbeat & driving",
    description: "Four-on-the-floor kick, plucks and a rolling bassline. Fits gyms and fitness studios.",
    file: "upbeat.mp3",
  },
  calm: {
    label: "Calm & focused",
    description: "Felt piano, soft strings and glockenspiel. Fits coaching centres and classes.",
    file: "calm.mp3",
  },
  none: { label: "No music", description: "Silent video — useful if you add your own track later.", file: "" },
} as const;

export type AudioTrackKey = keyof typeof AUDIO_TRACKS;
export const AUDIO_TRACK_KEYS = Object.keys(AUDIO_TRACKS) as [AudioTrackKey, ...AudioTrackKey[]];

/* ---------------------------------------------------------------- helpers */

export function estimateTimeSaved(frequencyPerMonth: number, minutesPerTask: number) {
  const minutes = frequencyPerMonth * minutesPerTask;
  const hours = minutes / 60;
  return {
    minutesPerMonth: minutes,
    hoursPerMonth: Math.round(hours * 10) / 10,
    hoursPerYear: Math.round(((hours * 12) / 1) * 10) / 10,
    calculation: `${frequencyPerMonth} runs/month × ${minutesPerTask} min = ${minutes} min/month ≈ ${Math.round(hours * 10) / 10} h/month`,
  };
}

export function formatPrice(rupees: number) {
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function formatHoursRange(h: { closed: boolean; open: string; close: string }) {
  if (h.closed) return "Closed";
  return `${h.open} – ${h.close}`;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Storefront chrome strings (Kannada where the owner publishes in Kannada). */
export const UI_STRINGS = {
  en: {
    menu: "Menu",
    highlights: "What people come back for",
    about: "The place",
    hours: "Opening hours",
    visit: "Find us",
    enquiry: "Send an enquiry",
    enquiryHint: "Questions about the menu or a table? Leave a note and we will reply.",
    name: "Your name",
    phone: "Phone or WhatsApp",
    email: "Email (optional)",
    message: "Your message",
    send: "Send enquiry",
    sent: "Thank you — your enquiry has reached the café.",
    whatsapp: "Message on WhatsApp",
    closed: "Closed",
    today: "Today",
    poweredBy: "Storefront by LocalLaunch",
    openNow: "Open now",
    closedNow: "Closed now",
    menuIntro: "Baked and brewed in-house",
  },
  kn: {
    menu: "ಮೆನು",
    highlights: "ಜನರು ಮತ್ತೆ ಬರುವ ಕಾರಣ",
    about: "ನಮ್ಮ ಬಗ್ಗೆ",
    hours: "ತೆರೆಯುವ ಸಮಯ",
    visit: "ನಮ್ಮನ್ನು ಹುಡುಕಿ",
    enquiry: "ವಿಚಾರಣೆ ಕಳುಹಿಸಿ",
    enquiryHint: "ಮೆನು ಅಥವಾ ಟೇಬಲ್ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಇದೆಯೇ? ಬರೆಯಿರಿ, ನಾವು ಉತ್ತರಿಸುತ್ತೇವೆ.",
    name: "ನಿಮ್ಮ ಹೆಸರು",
    phone: "ಫೋನ್ ಅಥವಾ ವಾಟ್ಸಾಪ್",
    email: "ಇಮೇಲ್ (ಐಚ್ಛಿಕ)",
    message: "ನಿಮ್ಮ ಸಂದೇಶ",
    send: "ವಿಚಾರಣೆ ಕಳುಹಿಸಿ",
    sent: "ಧನ್ಯವಾದ — ನಿಮ್ಮ ವಿಚಾರಣೆ ಕೆಫೆಗೆ ತಲುಪಿದೆ.",
    whatsapp: "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಸಂದೇಶ",
    closed: "ಮುಚ್ಚಲಾಗಿದೆ",
    today: "ಇಂದು",
    poweredBy: "LocalLaunch ನಿಂದ ಸ್ಟೋರ್‌ಫ್ರಂಟ್",
    openNow: "ಈಗ ತೆರೆದಿದೆ",
    closedNow: "ಈಗ ಮುಚ್ಚಲಾಗಿದೆ",
    menuIntro: "ನಮ್ಮದೇ ರುಚಿಯಲ್ಲಿ ತಯಾರಿಸಲಾಗಿದೆ",
  },
} as const;

export const DAY_LABELS_KN: Record<string, string> = {
  Mon: "ಸೋಮ",
  Tue: "ಮಂಗಳ",
  Wed: "ಬುಧ",
  Thu: "ಗುರು",
  Fri: "ಶುಕ್ರ",
  Sat: "ಶನಿ",
  Sun: "ಭಾನು",
};
