# Milford Dumpster Rental site playbook

This repository is a plain static website. There is no framework and no build step. Upload the `site/` folder to Cloudflare Pages with direct upload.

## Canonical base URL

The production host is:

```text
https://dumpsterrentalmilfordut.com
```

It appears in:

- every HTML canonical tag, Open Graph URL, Twitter URL, and JSON-LD `url` / `@id`
- `site/sitemap.xml`
- `site/robots.txt`
- `site/llms.txt`
- the HTML comment `CANONICAL_BASE` near the top of each page

To swap the host later, search and replace that exact origin across `site/` and this playbook. Keep the trailing-slash URL style (`/faq/`, `/quote/`, and so on). Do not put the `pages.dev` host back into canonical tags.

## Page structure

| Path | File | Purpose | Primary phrase |
| --- | --- | --- | --- |
| `/` | `site/index.html` | Home | dumpster rental Milford UT |
| `/dumpster-sizes/` | `site/dumpster-sizes/index.html` | Size hub | dumpster sizes / roll-off dumpster rental |
| `/dumpster-sizes/10-yard/` | `site/dumpster-sizes/10-yard/index.html` | 10 yard size | 10 yard dumpster rental Milford UT |
| `/dumpster-sizes/15-yard/` | `site/dumpster-sizes/15-yard/index.html` | 15 yard size | 15 yard dumpster rental Milford UT |
| `/dumpster-sizes/20-yard/` | `site/dumpster-sizes/20-yard/index.html` | 20 yard size | 20 yard dumpster rental Milford UT |
| `/dumpster-sizes/30-yard/` | `site/dumpster-sizes/30-yard/index.html` | 30 yard size | 30 yard dumpster rental Milford UT |
| `/residential-dumpster-rental/` | `site/residential-dumpster-rental/index.html` | Home cleanouts | residential dumpster rental Milford UT |
| `/construction-dumpster-rental/` | `site/construction-dumpster-rental/index.html` | Construction and roofing | construction dumpster rental Milford UT |
| `/junk-removal/` | `site/junk-removal/index.html` | Junk removal-style use | junk removal dumpster rental |
| `/service-area/` | `site/service-area/index.html` | Milford and nearby towns | dumpster rental near me |
| `/faq/` | `site/faq/index.html` | Question-and-answer page | dumpster rental FAQ |
| `/quote/` | `site/quote/index.html` | Quote request form | dumpster rental quote |
| `/privacy/` | `site/privacy/index.html` | Privacy policy | privacy |
| `/404.html` | `site/404.html` | Not-found page | n/a |

Shared assets:

- `site/css/styles.css`
- `site/js/nav.js`
- `site/js/quote.js`
- `site/favicon.svg`
- `site/assets/og-image.png`
- `site/sitemap.xml`
- `site/robots.txt`
- `site/llms.txt`
- `site/_headers`
- `site/_redirects`

Internal links use relative paths that include `index.html`, so the site works from a local folder as well as from Cloudflare Pages.

## Keyword map

Use the singular phrase **dumpster rental** everywhere. Do not use the plural form of that phrase.

| Page | Title focus | Supporting phrases |
| --- | --- | --- |
| Home | dumpster rental Milford UT | dumpster rental in Milford, Utah; Milford dumpster rental; dumpster rental near me; roll-off dumpster rental Milford UT |
| Size hub | dumpster sizes in Milford, Utah | roll-off dumpster rental; 10/15/20/30 yard dumpster rental |
| Size pages | `{size} yard dumpster rental Milford UT` | typical uses only; no prices |
| Residential | residential dumpster rental Milford UT | home cleanout dumpster rental |
| Construction | construction dumpster rental Milford UT | roofing debris; roll-off dumpster rental Milford UT |
| Junk removal | junk removal-style dumpster rental | roll-off left on site |
| Service area | dumpster rental near me | Milford, Minersville, Beaver, Cedar City area |
| FAQ | dumpster rental FAQ | question-style H2s with direct answers |
| Quote | dumpster rental quote Milford UT | project address, size, delivery date |

Each page has a unique title, unique meta description, one H1, canonical tag, and Open Graph tags. Service and FAQ pages use question-style H2s. Direct-answer paragraphs sit near the top of the main pages.

## Schema approach

Every indexable page includes JSON-LD for:

1. `LocalBusiness` with `name`, `url`, `description`, and `areaServed`. No `telephone`, no street address, no geo coordinates, no `AggregateRating`, and no `Review`.
2. `BreadcrumbList` matching the visible breadcrumb trail.

The FAQ page also includes `FAQPage` with the same questions and answers shown on the page.

`areaServed` lists Milford, Minersville, Beaver, Cedar City, and Beaver County. That describes the region. It does not claim offices in those towns.

## Copy rules

Keep these constraints when editing:

- Always write **dumpster rental**, never the plural.
- Do not invent prices, reviews, testimonials, awards, license claims, insurance claims, or years in business.
- Do not add a business phone number, `tel:` link, or street address until real details exist.
- Do not promise `24/7` service or a delivery window such as “within 2 hours”.
- Size pages describe typical uses only.
- Service-area copy stays factual: nearby towns are nearby; coverage is confirmed from the project address.

## Quote form

The form lives at `site/quote/index.html`. Fields:

- name
- email
- phone (optional, the customer’s own number)
- project address or ZIP
- dumpster size
- project type
- delivery date
- message

`site/js/quote.js` validates in the browser, then POSTs JSON to `/api/quote`. Success is shown only when the Worker returns `{ "ok": true }`.

The form posts to the standalone Worker in `worker/`, not a Pages Function. Pages Functions cannot use the `send_email` binding.

Hidden anti-spam fields:

- `website` honeypot
- `form_started_at` timestamp
- Cloudflare Turnstile widget

The Turnstile site key lives in one place:

```html
<div class="cf-turnstile" data-sitekey="TURNSTILE_SITE_KEY_HERE" data-theme="light"></div>
```

Replace `TURNSTILE_SITE_KEY_HERE` at deploy. For local widget checks only, you can temporarily use the documented always-pass test sitekey `1x00000000000000000000AA`. Do not commit a production secret.

### Deploy the quote Worker

Do these steps only when you are ready to go live. This repository task does not deploy, merge, or change DNS.

1. Verify the owner Gmail address as a Cloudflare Email Service destination address.
2. Onboard `dumpsterrentalmilfordut.com` for Email Sending so `quotes@dumpsterrentalmilfordut.com` can send.
3. Create a Turnstile widget for the production host. Keep the site key and secret out of git.
4. In `worker/wrangler.toml`, replace both `DESTINATION_EMAIL_HERE` values (`send_email.destination_address` and `vars.QUOTE_DESTINATION`) with the verified Gmail address.
5. In `site/quote/index.html`, replace `TURNSTILE_SITE_KEY_HERE` with the real Turnstile site key.
6. From `worker/`, install Wrangler and put the Turnstile secret:

```bash
cd worker
npm install
npx wrangler secret put TURNSTILE_SECRET
npx wrangler deploy
```

7. Upload `site/` to Cloudflare Pages as before. The Worker route `dumpsterrentalmilfordut.com/api/quote*` must be on the same zone so the quote page can POST to `/api/quote`.
8. Confirm `site/_headers` still allows `https://challenges.cloudflare.com` in CSP.

Local Worker test, without deploying:

```bash
cd worker
npm install
# worker/.dev.vars is gitignored
# TURNSTILE_SECRET=1x0000000000000000000000000000000AA
npx wrangler dev --local --port 8787 --var QUOTE_DESTINATION:quotes-test@example.com --var MOCK_EMAIL:true
npm test
```

`MOCK_EMAIL=true` is for local tests only. Leave it `false` in production so the Worker uses the `QUOTE_EMAIL` binding.

Use Turnstile test secrets only for local checks. Production must use the real Turnstile secret.

## Headers and redirects

`site/_headers` sets security headers (frame denial, content-type sniffing protection, referrer policy, permissions policy, and a same-origin CSP) plus cache rules. HTML is revalidated. CSS and JS cache for a day. The favicon and OG image cache for a week. `llms.txt` caches for a day.

JSON-LD is inline, so the CSP allows `'unsafe-inline'` for scripts. Page JavaScript itself is in external files. The quote page also loads Cloudflare Turnstile, so CSP allows `https://challenges.cloudflare.com` for `script-src`, `frame-src`, `style-src`, and `connect-src`.

`site/_redirects` maps a few short or `.html` paths to the canonical folder URLs.

### pages.dev hosts

Cloudflare Pages `_headers` supports host-specific absolute URL rules. The file marks these hosts `X-Robots-Tag: noindex`:

```text
https://:project.pages.dev/*
https://:version.:project.pages.dev/*
```

That covers the project `*.pages.dev` hostname and hash or branch preview hosts. The custom domain `https://dumpsterrentalmilfordut.com` is not matched, so it stays indexable.

This does not take the staging preview offline. People can still open the `pages.dev` URL. Search engines are asked not to index it.

Do not add a `pages.dev` to custom-domain redirect until `https://dumpsterrentalmilfordut.com` is live. A redirect before DNS is ready would break the current staging preview. After the custom domain works, a redirect is optional; the noindex headers already keep `pages.dev` out of search results.

## llms.txt

`site/llms.txt` follows the llms.txt convention: site name, a short summary, and key pages with absolute URLs on `https://dumpsterrentalmilfordut.com`. Keep the same copy rules as the HTML pages: singular **dumpster rental**, no prices, no ratings, no phone number, and no speed or hours claims.

## How to clone this template for another town

1. Copy the repository.
2. Replace the business name `Milford Dumpster Rental` with the new brand.
3. Replace Milford, Beaver County, Utah, and nearby town names in titles, headings, body copy, FAQ answers, schema `areaServed`, and the footer.
4. Update ZIP examples and factual geography. Do not invent offices, phones, or addresses.
5. Swap the canonical base URL as described above, including `site/llms.txt`.
6. Recolor `site/css/styles.css` if the new brand needs a different palette. Keep contrast high.
7. Recreate `site/assets/og-image.png` so the share image shows the new town and brand.
8. Keep the singular **dumpster rental** rule and the forbidden-claim list.
9. Upload the new `site/` folder. Do not upload `PLAYBOOK.md` unless you want it public; it is documentation at the repo root, outside `site/`.

## Local preview

From the repository root:

```bash
python3 -m http.server 8080 --directory site
```

Then open `http://127.0.0.1:8080/`. You can also open `site/index.html` directly because links are relative.
