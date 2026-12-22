# Milford Dumpster Rental

Static marketing site for dumpster rental in Milford, Utah.

## Deployable folder

Upload **`site/`** to Cloudflare Pages (direct upload). That folder is the complete site: HTML, CSS, JS, `sitemap.xml`, `robots.txt`, `llms.txt`, `_headers`, and `_redirects`.

The production canonical host is `https://dumpsterrentalmilfordut.com`.

There is no build step for the static site. The quote API is a separate Cloudflare Worker in `worker/`. Deploy steps are in `PLAYBOOK.md`.

## Documentation

See [PLAYBOOK.md](PLAYBOOK.md) for the page structure, keyword map, schema approach, quote-form wiring, canonical host, `pages.dev` noindex headers, and how to clone the template for another town.

## Local preview

```bash
python3 -m http.server 8080 --directory site
```
