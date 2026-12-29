// Reads a photo of a book page: returns the page's text, its page number, the book if it can tell,
// and a short summary with takeaways. The Anthropic key lives in this site's environment variables
// (ANTHROPIC_API_KEY) and is never sent to the browser or stored in the repository.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";

const ALLOWED = ["https://thenetflixer7-rgb.github.io", "http://localhost:8765"];
const MAX_IMAGES = 2, MAX_B64 = 2_600_000; // about 1.9 MB a photo after the app shrinks it

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "text", "page_first", "page_last", "book_title", "book_author", "summary", "takeaways"],
  properties: {
    readable: { type: "boolean", description: "False if the photo is not a readable page of printed text." },
    text: { type: "string", description: "The body text exactly as printed, in reading order, as plain running text." },
    page_first: { type: ["integer", "null"], description: "Lowest printed page number visible, or null." },
    page_last: { type: ["integer", "null"], description: "Highest printed page number visible, or null." },
    book_title: { type: ["string", "null"], description: "The book's title, only if you are confident. Otherwise null." },
    book_author: { type: ["string", "null"], description: "The author, only if you are confident. Otherwise null." },
    summary: { type: "string", description: "Two or three plain sentences on what this passage says." },
    takeaways: { type: "array", items: { type: "string" }, description: "Up to three short takeaways, one sentence each." },
  },
};

const PROMPT = `This is a photo of one or two facing pages of a printed book. The reader is about to read it out loud to practise English pronunciation, and an app will compare their speech with the words on the page.

Transcribe the body text exactly as printed, in reading order (left page, then right page), as plain running text. Join words hyphenated across line breaks. Leave out running headers, footers, page numbers and footnote markers, because the reader will not say them. Keep chapter titles and headings, because readers usually do say them. Do not correct, shorten or paraphrase anything, and do not add words that are not on the page.

Then say which book this is, only if the page itself (a running header, a chapter title, or text you recognise with confidence) tells you; a wrong guess is worse than null. Finally, write a short summary of the passage and up to three takeaways in simple, clear English, for a reader whose first language is French.`;

// Second job: fold the summaries of several reads from one day into a single summary.
const daySchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "takeaways"],
  properties: {
    summary: { type: "string", description: "Three to five plain sentences covering everything read that day, in reading order, with no repetition." },
    takeaways: { type: "array", items: { type: "string" }, description: "Up to four short takeaways, one sentence each, no duplicates." },
  },
};
const DAY_PROMPT = `Below are short summaries of passages a reader read out loud today from one book, in order. Some passages were read more than once, so summaries may overlap or repeat. Write one summary of the day's reading that covers all of it once, in reading order, and up to four takeaways. Use simple, clear English, for a reader whose first language is French. Use only what the summaries say; do not add facts about the book from memory.`;

const json = (body, status, origin) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": origin || ALLOWED[0],
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "POST, OPTIONS",
      vary: "origin",
    },
  });

export default async (req) => {
  const origin = req.headers.get("origin") || "";
  const ok = ALLOWED.includes(origin);
  if (req.method === "OPTIONS") return json({}, ok ? 200 : 403, ok ? origin : "");
  if (!ok) return json({ error: "forbidden" }, 403, "");
  if (req.method !== "POST") return json({ error: "method" }, 405, origin);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "no_key" }, 503, origin);

  let images, hint, summaries;
  try {
    const body = await req.json();
    images = body.images; hint = typeof body.book === "string" ? body.book.slice(0, 120) : ""; summaries = body.summaries;
  } catch { return json({ error: "bad_request" }, 400, origin); }

  if (summaries !== undefined) {
    if (!Array.isArray(summaries) || summaries.length < 2 || summaries.length > 12 || summaries.some((x) => typeof x !== "string" || !x.trim() || x.length > 1500))
      return json({ error: "bad_summaries" }, 400, origin);
    const client = new Anthropic({ timeout: 40_000, maxRetries: 1 });
    try {
      const response = await client.messages.parse({
        model: "claude-opus-5-6",
        max_tokens: 4000,
        output_config: { effort: "low", format: jsonSchemaOutputFormat(daySchema) },
        messages: [{ role: "user", content: DAY_PROMPT + "\n\n" + summaries.map((x, i) => `Passage ${i + 1}: ${x.trim()}`).join("\n\n") }],
      });
      if (response.stop_reason !== "end_turn" || !response.parsed_output) return json({ error: "no_output" }, 502, origin);
      return json(response.parsed_output, 200, origin);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return json({ error: "no_key" }, 503, origin);
      if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429, origin);
      return json({ error: "upstream" }, 502, origin);
    }
  }
  if (!Array.isArray(images) || !images.length || images.length > MAX_IMAGES || images.some((x) => typeof x !== "string" || x.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(x)))
    return json({ error: "bad_images" }, 400, origin);

  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  try {
    const response = await client.messages.parse({
      model: "claude-opus-5-6",
      max_tokens: 16000,
      output_config: { effort: "low", format: jsonSchemaOutputFormat(schema) },
      messages: [{
        role: "user",
        content: [
          ...images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })),
          { type: "text", text: PROMPT + (hint ? `\n\nThe reader's app currently says they are reading: "${hint}". Treat that as a hint, not a fact.` : "") },
        ],
      }],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) return json({ error: "no_output" }, 502, origin);
    return json(response.parsed_output, 200, origin);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "no_key" }, 503, origin);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "busy" }, 429, origin);
    if (e instanceof Anthropic.APIError) return json({ error: "upstream", status: e.status || 0 }, 502, origin);
    return json({ error: "no_output" }, 502, origin);
  }
};

export const config = {
  path: "/api/page",
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
