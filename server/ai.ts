import { invokeLLM, type Message } from "./_core/llm";
import type {
  AutomationRequest,
  Business,
  BusinessHour,
  ContentPayload,
  MenuItem,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeType,
} from "../drizzle/schema";
import { NODE_META, WORKFLOW_STATUS_META } from "../shared/domain";
import { verticalFor } from "../shared/domain";

/**
 * Fast, structured-output capable model. The catalog is not guaranteed to keep a
 * default route that supports response_format, so we always name a model and
 * recover by retrying once without response_format.
 */
const MODEL = "gemini-3-flash-preview";

export class AIError extends Error {}

/** Models sometimes emit literal newlines inside JSON strings; escape them before parsing. */
function repairControlCharacters(input: string): string {
  let output = "";
  let inString = false;
  let escaped = false;
  for (const char of input) {
    if (inString) {
      if (escaped) {
        output += char;
        escaped = false;
        continue;
      }
      if (char === "\\") {
        output += char;
        escaped = true;
        continue;
      }
      if (char === '"') {
        output += char;
        inString = false;
        continue;
      }
      if (char === "\n") {
        output += "\\n";
        continue;
      }
      if (char === "\r") continue;
      if (char === "\t") {
        output += "\\t";
        continue;
      }
      output += char;
      continue;
    }
    if (char === '"') inString = true;
    output += char;
  }
  return output.replace(/,\s*([}\]])/g, "$1");
}

function parseJsonLoose<T>(text: string): T {
  let value = text.trim();
  const fence = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) value = fence[1].trim();
  try {
    return JSON.parse(value) as T;
  } catch {
    const start = value.indexOf("{");
    const end = value.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const slice = value.slice(start, end + 1);
      try {
        return JSON.parse(slice) as T;
      } catch {
        return JSON.parse(repairControlCharacters(slice)) as T;
      }
    }
    throw new AIError("The AI reply was not valid JSON");
  }
}

async function chat(messages: Message[], schema: { name: string; schema: Record<string, unknown> }): Promise<string> {
  // First attempt: structured output with the named model.
  let result = await invokeLLM({
    model: MODEL,
    messages,
    responseFormat: { type: "json_schema", json_schema: { name: schema.name, schema: schema.schema, strict: true } },
  });

  const failure = (result as unknown as { error?: { message?: string } }).error;
  if (failure) {
    throw new AIError(`AI request failed: ${failure.message ?? "unknown error"}`);
  }
  let content = result.choices?.[0]?.message?.content;
  let text = typeof content === "string" ? content : "";

  if (!text.trim()) {
    // Recovery path from the LLM guide: retry once without response_format.
    result = await invokeLLM({ model: MODEL, messages });
    content = result.choices?.[0]?.message?.content;
    text = typeof content === "string" ? content : "";
  }
  if (!text.trim()) throw new AIError("The AI returned no content. Try again in a moment.");
  return text;
}

async function chatJson<T>(
  system: string,
  user: string,
  schemaName: string,
  schema: Record<string, unknown>,
): Promise<T> {
  const messages: Message[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
  const text = await chat(messages, { name: schemaName, schema });
  try {
    return parseJsonLoose<T>(text);
  } catch {
    // One corrective retry: ask again and insist on strict, single-line JSON strings.
    const retry = await chat(
      [...messages, { role: "user", content: "Return the same result as one valid JSON object only. Escape newlines inside strings as \\n." }],
      { name: schemaName, schema },
    );
    return parseJsonLoose<T>(retry);
  }
}

/* ------------------------------------------------------------- fact sheet */

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function describeHours(hours: BusinessHour[]) {
  return hours
    .map(h => `${h.day}: ${h.closed ? "closed" : `${h.open}–${h.close}`}`)
    .join("; ");
}

export function buildFactSheet(business: Business, menu: MenuItem[], approvedCopy?: ContentPayload | null) {
  const lines = [
    `Business name: ${business.name}`,
    `Type: ${verticalFor(business.type).label}`,
    `Neighbourhood: ${business.neighborhood ?? "not provided"}`,
    `Address: ${business.address ?? "not provided"}`,
    `Owner description: ${business.description ?? "not provided"}`,
    `Opening hours: ${describeHours(business.hours as BusinessHour[])}`,
    `Phone: ${business.phone ?? "not provided"}`,
    `WhatsApp: ${business.whatsapp ?? "not provided"}`,
    `Preferred language: ${business.language === "kn" ? "Kannada" : "English"}`,
    "Offerings (item — price in INR — category):",
    ...(menu.length > 0
      ? menu.map(m => `- ${m.name}${m.nameKn ? ` (${m.nameKn})` : ""} — ₹${m.price} — ${m.category}${m.isHighlight ? " [highlight]" : ""}`)
      : ["- No items entered"]),
  ];
  if (approvedCopy?.about) lines.push(`Owner-approved about text: ${approvedCopy.about}`);
  if (approvedCopy?.highlights?.length) lines.push(`Owner-approved highlights: ${approvedCopy.highlights.join(" | ")}`);
  return lines.join("\n");
}

const FACT_LOCK_RULES = `You write for an Indian neighbourhood business — a café, bakery, restaurant, gym, coaching centre or salon.
HARD RULES:
- Use ONLY facts in the FACT SHEET. Never invent prices, offers, discounts, awards, ratings, founding years, chef names, ingredients, sourcing claims, events, delivery or booking services.
- Never add "best in the city", "since 19xx", "award-winning", "organic", "imported" or similar unless the fact sheet states it.
- Do not promise anything the fact sheet does not support (free wifi, parking, seating counts).
- Keep the owner's own wording where possible. Write warm, plain, specific English or Kannada — no hype.
- If something a good page would normally say is unknown, leave it out and add a short entry to "claims" describing what the owner should add or confirm (e.g. "Confirm whether you offer takeaway").`;

/* --------------------------------------------------------------- copy gen */

const storefrontSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "subhead", "about", "highlights", "menuIntro", "closing", "claims"],
  properties: {
    headline: { type: "string", description: "Max 9 words, specific to this place" },
    subhead: { type: "string", description: "One sentence, max 22 words" },
    about: { type: "string", description: "60–110 words about the place, only from facts" },
    highlights: { type: "array", items: { type: "string" }, description: "3 short phrases, each max 8 words" },
    menuIntro: { type: "string", description: "One line introducing the menu, max 16 words" },
    closing: { type: "string", description: "One closing line inviting a visit, max 16 words" },
    claims: { type: "array", items: { type: "string" }, description: "Claims or details the owner must confirm" },
  },
} as const;

export async function generateStorefrontCopy(
  business: Business,
  menu: MenuItem[],
  language: "en" | "kn",
): Promise<{ payload: ContentPayload; claims: string[] }> {
  const factSheet = buildFactSheet(business, menu);
  const data = await chatJson<{
    headline: string;
    subhead: string;
    about: string;
    highlights: string[];
    menuIntro: string;
    closing: string;
    claims: string[];
  }>(
    `${FACT_LOCK_RULES}\nReturn JSON only.`,
    `FACT SHEET\n${factSheet}\n\nWrite the storefront copy in ${
      language === "kn" ? "Kannada (ಕನ್ನಡ script)" : "English"
    } for a single-page public website.`,
    "storefront_copy",
    storefrontSchema,
  );
  return {
    payload: {
      headline: data.headline,
      subhead: data.subhead,
      about: data.about,
      highlights: (data.highlights ?? []).slice(0, 3),
      menuIntro: data.menuIntro,
      closing: data.closing,
    },
    claims: (data.claims ?? []).filter(Boolean),
  };
}

const promoCaptionsSchema = {
  type: "object",
  additionalProperties: false,
  required: ["captions", "claims"],
  properties: {
    captions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "body"],
        properties: {
          title: { type: "string" },
          body: { type: "string" },
        },
      },
      description: "Exactly 6 captions: opening, 3 menu highlights, neighbourhood, closing",
    },
    claims: { type: "array", items: { type: "string" } },
  },
} as const;

export async function generatePromoCaptions(
  business: Business,
  menu: MenuItem[],
  language: "en" | "kn",
): Promise<{ payload: ContentPayload; claims: string[] }> {
  const factSheet = buildFactSheet(business, menu);
  const highlights = menu.filter(m => m.isHighlight).slice(0, 3);
  const data = await chatJson<{ captions: { title: string; body: string }[]; claims: string[] }>(
    `${FACT_LOCK_RULES}\nReturn JSON only.`,
    `FACT SHEET\n${factSheet}\n\nWrite 6 short captions for a 30-second vertical promo video in ${
      language === "kn" ? "Kannada (ಕನ್ನಡ script)" : "English"
    }.\nCaption 1 opens the video (title max 5 words, body max 10 words).\nCaptions 2–4 are for these menu highlights: ${
      highlights.map(h => `${h.name} (₹${h.price})`).join(", ") || "pick three menu items that exist"
    }. Use the exact prices from the fact sheet.\nCaption 5 is about the neighbourhood or the counter.\nCaption 6 closes with an invitation. Titles max 5 words, bodies max 12 words.`,
    "promo_captions",
    promoCaptionsSchema,
  );
  return { payload: { promoCaptions: data.captions.slice(0, 6) }, claims: (data.claims ?? []).filter(Boolean) };
}

const translationSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "subhead", "about", "highlights", "menuIntro", "closing", "claims"],
  properties: {
    headline: { type: "string" },
    subhead: { type: "string" },
    about: { type: "string" },
    highlights: { type: "array", items: { type: "string" } },
    menuIntro: { type: "string" },
    closing: { type: "string" },
    claims: { type: "array", items: { type: "string" } },
  },
} as const;

export async function translateStorefrontCopy(
  source: ContentPayload,
  target: "en" | "kn",
): Promise<{ payload: ContentPayload; claims: string[] }> {
  const data = await chatJson<{
    headline: string;
    subhead: string;
    about: string;
    highlights: string[];
    menuIntro: string;
    closing: string;
    claims: string[];
  }>(
    `You translate small-business copy faithfully. Never add facts, prices or promises that are not in the source. Return JSON only.`,
    `Translate this storefront copy into ${target === "kn" ? "natural, idiomatic Kannada (ಕನ್ನಡ script)" : "natural English"}.
Keep prices, numbers, names and times exactly as written. Keep the same tone and length.
SOURCE JSON:
${JSON.stringify(source, null, 2)}
Return "claims": [] unless a phrase cannot be translated faithfully.`,
    "translation",
    translationSchema,
  );
  return {
    payload: {
      headline: data.headline,
      subhead: data.subhead,
      about: data.about,
      highlights: data.highlights ?? [],
      menuIntro: data.menuIntro,
      closing: data.closing,
      translationOf: source.headline,
    },
    claims: (data.claims ?? []).filter(Boolean),
  };
}

/* ------------------------------------------------------------------ leads */

const CATEGORY_GUIDANCE: Record<string, string> = {
  "Menu question": "asks about items, prices, ingredients or availability",
  "Booking request": "asks to reserve a table, pre-order or plan a visit for a group",
  "Catering enquiry": "asks about catering or a bulk order",
  "Custom order": "asks for a custom cake or made-to-order box",
  "Table booking": "asks to reserve a table",
  "Party enquiry": "asks about hosting a group or party",
  "Membership enquiry": "asks about joining, membership plans or monthly fees",
  "Trial class booking": "asks to try a free or paid trial class",
  "Personal training": "asks about one-to-one training or a coach",
  "Course enquiry": "asks about a course, subject or batch timing",
  "Admission / demo class": "asks to enrol or attend a demo class",
  "Fee structure": "asks specifically about fees, instalments or discounts",
  "Appointment request": "asks to book an appointment or a slot",
  "Service & pricing": "asks about a service, its price or duration",
  "Bridal / event": "asks about bridal, party or event styling",
  Feedback: "is a compliment or complaint",
  "General enquiry": "is anything else",
};

export async function categorizeLead(
  message: string,
  business: Business,
): Promise<{ category: string; reason: string }> {
  const vertical = verticalFor(business.type);
  const categories = vertical.categories;
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["category", "reason"],
    properties: {
      category: { type: "string", enum: categories },
      reason: { type: "string", description: "One short sentence explaining the choice" },
    },
  } as const;
  const guidance = categories
    .map(category => `- "${category}" — the customer ${CATEGORY_GUIDANCE[category] ?? "fits this request"}`)
    .join("\n");
  const data = await chatJson<{ category: string; reason: string }>(
    `You sort enquiries for ${business.name}, a ${vertical.label.toLowerCase()} in ${business.neighborhood ?? "India"}. Return JSON only.`,
    `Categorise this customer enquiry as exactly one of: ${categories.join(", ")}.
${guidance}
Pick the closest match; when unsure, use "${categories[categories.length - 1]}".
ENQUIRY:
${message}`,
    "lead_category",
    schema,
  );
  const category = categories.includes(data.category) ? data.category : categories[categories.length - 1];
  return { category, reason: data.reason };
}
const replySchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "claims"],
  properties: {
    reply: { type: "string", description: "The draft reply, ready to send" },
    claims: { type: "array", items: { type: "string" } },
  },
} as const;

export async function draftLeadReply(
  lead: { name: string; message: string; language: "en" | "kn" },
  business: Business,
  menu: MenuItem[],
): Promise<{ reply: string; claims: string[] }> {
  const factSheet = buildFactSheet(business, menu);
  const data = await chatJson<{ reply: string; claims: string[] }>(
    `${FACT_LOCK_RULES}
You draft replies for the business owner. Never promise a table, discount, delivery, seat or trial class unless the fact sheet states it. If the enquiry needs the owner's decision (a booking, a bulk order), say the owner will confirm — do not confirm it yourself. Return JSON only.`,
    `FACT SHEET\n${factSheet}\n\nCUSTOMER: ${lead.name}\nENQUIRY: ${lead.message}\n\nDraft a warm, short reply (max 90 words) in ${
      lead.language === "kn" ? "Kannada" : "English"
    }. Answer only what the facts support, mention prices exactly as listed, and sign off as "— ${business.name}". Put anything you could not answer into "claims".`,
    "lead_reply",
    replySchema,
  );
  return { reply: data.reply, claims: (data.claims ?? []).filter(Boolean) };
}

/* -------------------------------------------------------------- automation */

const automationSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "missingDetails", "followUpQuestion", "requirements"],
  properties: {
    summary: { type: "string", description: "3–4 sentences summarising the automation in plain language" },
    missingDetails: { type: "array", items: { type: "string" }, description: "Concrete missing details" },
    followUpQuestion: { type: "string", description: "One concise follow-up question, or empty string if nothing is missing" },
    requirements: { type: "array", items: { type: "string" }, description: "Accounts/connections the owner must set up" },
  },
} as const;

export async function summarizeAutomationRequest(request: AutomationRequest) {
  return chatJson<{
    summary: string;
    missingDetails: string[];
    followUpQuestion: string;
    requirements: string[];
  }>(
    `You are an automation analyst for small neighbourhood businesses in India (cafés, bakeries, gyms, coaching centres, salons). Be concrete and brief. Return JSON only.`,
    `The owner answered six questions about a repetitive task:
1. Repetitive task: ${request.repetitiveTask}
2. What should start it: ${request.startEvent}
3. Steps taken today: ${request.currentSteps}
4. Tools/services involved: ${request.tools || "(none stated)"}
5. Actions that need owner approval: ${request.approvals || "(none stated)"}
6. What should happen if a step fails: ${request.onFailure || "(none stated)"}

Summarise the automation, list what is genuinely missing to build it, ask ONE concise follow-up question that would unblock the biggest gap (empty string if nothing important is missing), and list the accounts or connections the owner must set up.`,
    "automation_summary",
    automationSchema,
  );
}

const graphSchema = {
  type: "object",
  additionalProperties: false,
  required: ["name", "description", "nodes", "edges"],
  properties: {
    name: { type: "string", description: "Max 6 words" },
    description: { type: "string", description: "One sentence" },
    nodes: {
      type: "array",
      minItems: 4,
      maxItems: 9,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "type", "label", "description", "connector"],
        properties: {
          id: { type: "string", description: "kebab-case id, e.g. n1, n2" },
          type: { type: "string", enum: ["trigger", "condition", "ai", "action", "approval", "failure"] },
          label: { type: "string", description: "Max 6 words" },
          description: { type: "string", description: "One sentence in plain language" },
          connector: { type: "string", enum: ["in_app", "email", "whatsapp", "sheets"] },
        },
      },
    },
    edges: {
      type: "array",
      minItems: 3,
      maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["source", "target", "label"],
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          label: { type: "string" },
        },
      },
    },
  },
} as const;

type RawGraph = {
  name: string;
  description: string;
  nodes: { id: string; type: WorkflowNodeType; label: string; description: string; connector: string }[];
  edges: { source: string; target: string; label: string }[];
};

export async function generateWorkflowGraph(request: AutomationRequest, summary: string) {
  const raw = await chatJson<RawGraph>(
    `You design automation workflows. Use ONLY these node types: ${Object.keys(NODE_META).join(", ")}.
Rules:
- Exactly one trigger node, connected to the rest.
- Any action that contacts a customer or writes to another app must use connector "email", "whatsapp" or "sheets"; in-app actions use "in_app".
- Include an approval node before any customer-facing send.
- Include exactly one failure node, reached by an edge labelled "on failure".
- Keep it linear enough for a shop owner to read (4–9 nodes). Return JSON only.`,
    `Design a workflow for this automation.
OWNER ANSWERS: ${JSON.stringify(request)}
ANALYSIS: ${summary}
Node descriptions must be concrete for this business.`,
    "workflow_graph",
    graphSchema,
  );

  const nodes: WorkflowNode[] = raw.nodes.map((node, index) => ({
    id: node.id || `n${index + 1}`,
    type: node.type,
    position: { x: index % 2 === 0 ? 40 : 380, y: Math.floor(index / 2) * 190 },
    data: {
      type: node.type,
      label: node.label,
      description: node.description,
      params: { description: node.description },
      connector: (node.connector as WorkflowNode["data"]["connector"]) ?? "in_app",
    },
  }));
  const ids = new Set(nodes.map(n => n.id));
  const edges: WorkflowEdge[] = raw.edges
    .filter(e => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
    .map((e, index) => ({
      id: `e${index + 1}`,
      source: e.source,
      target: e.target,
      label: e.label,
      kind: e.label.toLowerCase().includes("failure") ? "failure" : "default",
    }));

  return { name: raw.name, description: raw.description, nodes, edges };
}

/* --------------------------------------------------------------- workflow */

export function describeWorkflowStatus(status: keyof typeof WORKFLOW_STATUS_META) {
  return WORKFLOW_STATUS_META[status].description;
}
