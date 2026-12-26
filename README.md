# Tile-grid site

A rebuild of the 2006 Flash site in `easaen.swf`. Markdown files become tiles.

    npm install
    npm run dev       # build and preview
    npm test
    npm run deploy    # Cloudflare Workers static assets

After a change, run `npm run dev` again, or run `npm run build` while the preview is open.

## Content

- `content/01-name.md` is a tile. The number sets the order, the name sets the address.
- `content/02-name/` is a tile with sub-tiles. It needs an `index.md` with only a label.
- Each file starts with front matter. `new: true` makes a top-level tile blink.

      ---
      label: faq
      new: true
      ---
      Markdown text.

- Put images in `src/images/` and link to them as `images/name.jpg`.

## Settings: `site.json`

`title`, `back` (label of the back tile), `columns`, `palette` (six-digit hex colours), and `speed` (2 is half speed).

## Deployment

A push to `master` runs `.github/workflows/deploy.yml`, which tests, builds and deploys to https://flash.j7y.co.
It needs two GitHub Actions secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`, a token with these permissions only:
  - Account: Workers `Admin` at the product scope (older name: Workers Scripts Edit). The first deploy creates the Worker, and `Editor` cannot do that. `Editor` is enough later.
  - Zone `j7y.co`: Workers Routes Write (or Edit), for the custom domain.

The first deploy creates the DNS record and the certificate. `flash.j7y.co` must not have a CNAME record before that.
