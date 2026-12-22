import { EmailMessage } from "cloudflare:email";

const ALLOWED_SIZES = new Set(["10", "15", "20", "30", "unsure"]);
const ALLOWED_TYPES = new Set([
  "residential",
  "construction",
  "roofing",
  "junk",
  "other",
]);
const MIN_FILL_MS = 3000;
const MAX_BODY_BYTES = 16 * 1024;
const LIMITS = {
  name: 100,
  email: 254,
  phone: 30,
  project_location: 200,
  dumpster_size: 20,
  project_type: 40,
  delivery_date: 10,
  message: 2000,
  turnstile: 2048,
  honeypot: 200,
  started: 20,
};

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);

    if (request.method === "OPTIONS") {
      if (!cors) return json({ ok: false, error: "Origin not allowed." }, 403);
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== "POST") {
      return json({ ok: false, error: "Use POST to submit a quote request." }, 405, cors);
    }

    if (request.headers.get("Origin") && !cors) {
      return json({ ok: false, error: "Origin not allowed." }, 403);
    }

    try {
      const payload = await readPayload(request);
      if (payload.error) {
        return json({ ok: false, error: payload.error }, payload.status, cors);
      }

      const fields = normalizeFields(payload.data);

      // Silent drop: bots that fill the honeypot or submit too quickly.
      if (fields.website) {
        return json({ ok: true }, 200, cors);
      }
      if (!fields.form_started_at || tooFast(fields.form_started_at)) {
        return json({ ok: true }, 200, cors);
      }

      const invalid = validateFields(fields);
      if (invalid) {
        return json({ ok: false, error: invalid }, 400, cors);
      }

      if (!env.TURNSTILE_SECRET) {
        return json({ ok: false, error: "Quote form is not configured yet." }, 500, cors);
      }

      const turnstileOk = await verifyTurnstile(
        env.TURNSTILE_SECRET,
        fields.turnstile,
        request.headers.get("CF-Connecting-IP"),
      );
      if (!turnstileOk) {
        return json(
          { ok: false, error: "Spam check failed. Refresh the page and try again." },
          400,
          cors,
        );
      }

      const destination = env.QUOTE_DESTINATION;
      const mockEmail = env.MOCK_EMAIL === "true";
      if (!destination || (!mockEmail && destination === "DESTINATION_EMAIL_HERE")) {
        return json({ ok: false, error: "Quote form is not configured yet." }, 500, cors);
      }

      await sendQuoteEmail(env, destination, fields, mockEmail);
      return json({ ok: true }, 200, cors);
    } catch (error) {
      console.error(JSON.stringify({ event: "quote_error", message: String(error) }));
      return json(
        { ok: false, error: "The quote request could not be sent. Please try again." },
        500,
        cors,
      );
    }
  },
};

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return {};
  if (!isAllowedOrigin(origin, request.url)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function isAllowedOrigin(origin, requestUrl) {
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const requestOrigin = new URL(requestUrl).origin;
  if (parsed.origin === requestOrigin) return true;
  if (parsed.protocol !== "https:") return false;
  if (parsed.hostname === "dumpsterrentalmilfordut.com") return true;
  if (parsed.hostname.endsWith(".pages.dev")) return true;
  return false;
}

async function readPayload(request) {
  const length = Number(request.headers.get("Content-Length") || "0");
  if (length > MAX_BODY_BYTES) {
    return { error: "The quote request is too large.", status: 413 };
  }

  const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { error: "The quote request is too large.", status: 413 };
  }

  try {
    if (contentType.includes("application/json")) {
      const data = JSON.parse(raw || "{}");
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        return { error: "Send the quote request as JSON or form data.", status: 400 };
      }
      return { data };
    }
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data") ||
      contentType === ""
    ) {
      const params = new URLSearchParams(raw);
      return { data: Object.fromEntries(params.entries()) };
    }
  } catch {
    return { error: "The quote request could not be read.", status: 400 };
  }

  return { error: "Send the quote request as JSON or form data.", status: 415 };
}

function normalizeFields(data) {
  const get = (key) => String(data[key] ?? "").trim();
  return {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    project_location: get("project_location"),
    dumpster_size: get("dumpster_size"),
    project_type: get("project_type"),
    delivery_date: get("delivery_date"),
    message: get("message"),
    website: get("website"),
    form_started_at: get("form_started_at"),
    turnstile: get("cf-turnstile-response") || get("turnstile"),
  };
}

function tooFast(startedAt) {
  const started = Number(startedAt);
  if (!Number.isFinite(started) || started <= 0) return true;
  return Date.now() - started < MIN_FILL_MS;
}

function validateFields(fields) {
  if (!fields.name) return "Enter your name.";
  if (fields.name.length > LIMITS.name) return "Name is too long.";
  if (!fields.email) return "Enter your email address.";
  if (fields.email.length > LIMITS.email || !isEmail(fields.email)) {
    return "Enter a valid email address.";
  }
  if (fields.phone) {
    if (fields.phone.length > LIMITS.phone) return "Phone number is too long.";
    const digits = fields.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      return "Enter a phone number with at least 10 digits, or leave this blank.";
    }
  }
  if (!fields.project_location) return "Enter the project address or ZIP code.";
  if (fields.project_location.length > LIMITS.project_location) {
    return "Project address or ZIP is too long.";
  }
  if (!ALLOWED_SIZES.has(fields.dumpster_size)) return "Choose a dumpster size.";
  if (!ALLOWED_TYPES.has(fields.project_type)) return "Choose a project type.";
  if (!isIsoDate(fields.delivery_date)) return "Choose a preferred delivery date.";
  if (fields.message.length > LIMITS.message) return "Message is too long.";
  if (!fields.turnstile) return "Complete the spam check and try again.";
  if (fields.turnstile.length > LIMITS.turnstile) return "Spam check failed. Refresh the page and try again.";
  return "";
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function verifyTurnstile(secret, token, remoteip) {
  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (remoteip) body.set("remoteip", remoteip);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) return false;
  const result = await response.json();
  return Boolean(result && result.success);
}

async function sendQuoteEmail(env, destination, fields, mockEmail) {
  const fromEmail = env.FROM_EMAIL || "quotes@dumpsterrentalmilfordut.com";
  const fromName = env.FROM_NAME || "Milford Dumpster Rental Website";
  const subject = "New dumpster rental quote request – Milford, UT";
  const text = buildText(fields);
  const html = buildHtml(fields);
  const raw = buildMime({
    fromName,
    fromEmail,
    to: destination,
    replyTo: fields.email,
    subject,
    text,
    html,
  });
  if (mockEmail) {
    console.log(
      JSON.stringify({
        event: "mock_email",
        to: destination,
        from: fromEmail,
        replyTo: fields.email,
        subject,
      }),
    );
    return;
  }
  const message = new EmailMessage(fromEmail, destination, raw);
  await env.QUOTE_EMAIL.send(message);
}

function buildText(fields) {
  return [
    "New dumpster rental quote request",
    "",
    `Name: ${fields.name}`,
    `Email: ${fields.email}`,
    `Phone: ${fields.phone || "(not provided)"}`,
    `Project address or ZIP: ${fields.project_location}`,
    `Dumpster size: ${fields.dumpster_size}`,
    `Project type: ${fields.project_type}`,
    `Preferred delivery date: ${fields.delivery_date}`,
    `Message: ${fields.message || "(none)"}`,
  ].join("\n");
}

function buildHtml(fields) {
  const row = (label, value) =>
    `<tr><th align="left" style="padding:4px 8px 4px 0">${escapeHtml(label)}</th><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`;
  return `<!DOCTYPE html><html><body>
<p>New dumpster rental quote request</p>
<table>
${row("Name", fields.name)}
${row("Email", fields.email)}
${row("Phone", fields.phone || "(not provided)")}
${row("Project address or ZIP", fields.project_location)}
${row("Dumpster size", fields.dumpster_size)}
${row("Project type", fields.project_type)}
${row("Preferred delivery date", fields.delivery_date)}
${row("Message", fields.message || "(none)")}
</table>
</body></html>`;
}

function buildMime({ fromName, fromEmail, to, replyTo, subject, text, html }) {
  const boundary = "milford_" + crypto.randomUUID().replace(/-/g, "");
  const headers = [
    `From: ${encodeHeaderName(fromName)} <${fromEmail}>`,
    `To: ${to}`,
    `Reply-To: ${replyTo}`,
    `Subject: ${encodeSubject(subject)}`,
    "MIME-Version: 1.0",
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@dumpsterrentalmilfordut.com>`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    text,
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    html,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return headers.join("\r\n") + "\r\n\r\n" + body;
}

function encodeHeaderName(name) {
  return `"${String(name).replace(/["\\]/g, "")}"`;
}

function encodeSubject(subject) {
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  const bytes = new TextEncoder().encode(subject);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function json(body, status = 200, cors = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(cors || {}),
    },
  });
}
