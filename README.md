# Milford Dumpster Rental

Static marketing site for dumpster rental in Milford, Utah.

## Deployable folder

Upload **`site/`** to Cloudflare Pages (direct upload). That folder is the complete site: HTML, CSS, JS, `sitemap.xml`, `robots.txt`, `_headers`, and `_redirects`.

There is no build step.

## Documentation

See [PLAYBOOK.md](PLAYBOOK.md) for the page structure, keyword map, schema approach, quote-form wiring, canonical URL swap, and how to clone the template for another town.

## Local preview

```bash
python3 -m http.server 8080 --directory site
```
