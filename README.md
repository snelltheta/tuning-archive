# Tuning Archive

A free, playable encyclopedia of musical tunings for **tuningarchive.com**. Every page has a keyboard you can play, the computed numbers behind the sound, and downloadable Scala (`.scl`) and AnaMark (`.tun`) files.

The site has 281 pages:

- 68 EDO pages (5 to 72)
- 115 scale pages across 12, 15, 16, 17, 19, 22, 24, 26, 31, 41, 53 and 72 EDO
- 34 chords
- 18 just intonation and historical tunings
- 23 world tunings
- 10 concept pages
- 13 hubs and tools: home, the family indexes, the scale family tree, compare, the full-screen keyboard, search and about

It is a static site built with Astro and hosted on Cloudflare Pages.

> **Before launch, read "The intros need a person" below.** Every written intro is an AI draft marked `reviewed: false`. Until a person reviews them, every page is `noindex` and the sitemap is empty. This is on purpose (quality gate 3).

## Build and run

Needs Node 22.23 or newer (`.nvmrc` says 22).

```sh
npm install
npm run build      # pipeline → astro build → postbuild (gates, sitemaps, share images) → pagefind
npm run preview    # serves dist/ at http://localhost:4321, the way Cloudflare does
npm run dev        # live-reloading dev server (no search, no gates)
```

A clean `npm run build` took 12 seconds in the build container, 5 seconds when share images are cached. The spec's limit is 10 minutes.

### Tests

```sh
npm test               # Vitest: math, data, keyboards, gates, SEO, MIDI, script size, built-site checks
npm run test:e2e       # Playwright: sound, multi-touch, scripts-off reading, every page plays, MIDI, analytics events
npm run lighthouse     # Lighthouse (mobile) on 30 pages → reports/lighthouse.md
```

Run `npm run build` first. The built-site tests read `dist/` and `reports/quality.json`. Playwright uses the Chromium it installs (`npx playwright install chromium`). Lighthouse uses `CHROME_PATH` or a Playwright Chromium.

## How it fits together

| Folder | What's in it |
| --- | --- |
| `data/tunings/*.json`, `data/scales/*.json`, `data/chords.json`, `data/sources.json` | The source data, checked against the schemas in `pipeline/schemas/` |
| `src/music/` | The music math: ratios, EDOs, scales, MOS, chords, keyboard layouts, `.scl`/`.tun` files, MIDI |
| `pipeline/` | TypeScript that turns data into `data/derived/*.json` (`run.ts`), and checks the built site (`postbuild.ts`) |
| `content/` | Written text, one Markdown file per page (see below) |
| `src/pages/`, `src/components/`, `src/layouts/` | Astro templates. Browser code is in `src/components/client/` |
| `src/site.config.ts` | **The one settings file**: site address, analytics, app link, sign-up form |
| `reports/quality.md` | Which pages fail which quality gate, and why (rewritten on every build) |
| `DECISIONS.md` | Every choice made where the spec left room |

## The intros need a person

Each page's intro lives in `content/`:

| Page | File |
| --- | --- |
| EDO | `content/31-edo.md` |
| Scale | `content/31-edo/mosh.md` |
| Other tuning | `content/werckmeister-3.md` |
| Chord | `content/harmonic-seventh.md` |
| Concept | `content/learn/cents.md` |
| Hub | `content/hubs/edo.md` |

All 281 were drafted by the build agent and start with:

```md
---
reviewed: false
---
```

To publish a page:

1. Read its intro.
2. Fix anything wrong, unclear or copied.
3. Change the line to `reviewed: true`.

On the next build the page loses its `noindex` and joins the sitemap, as long as it passes the other gates. Dates, names and history in the drafts deserve the closest look. Numbers on the page are computed, so they don't need checking by hand.

Writing rules from the spec: everyday words, explain each term, sentences under 25 words, at least 80 words, never copy from another site.

## Quality report

Every build rewrites `reports/quality.md`, which lists each noindexed page and the gate it failed:

1. **plays**: there is something to play. Playwright clicks Play on every page.
2. **observes**: at least 5 computed observations that no linked neighbour repeats.
3. **written**: an intro of 80+ words with `reviewed: true`, and 150+ visible words on the page.
4. **original**: the intro isn't over 80% similar to another intro of the same type.
5. **connects**: a way up and at least 3 sideways links.
6. **labelled**: unverified facts are labelled.

The build itself fails if a page is more than 4 clicks from home, if two pages share a title or description, or if structured data is broken.

## Adding a tuning

1. Add a record to the right file in `data/tunings/`: `ji.json`, `historical.json` or `world.json`. EDOs come from `pipeline/generate-edos.ts`. For example:

   ```json
   {
     "id": "my-tuning",
     "kind": "ji",
     "name": "My tuning",
     "aka": [],
     "summary": "One plain sentence saying what it is.",
     "period": { "ratio": "2/1" },
     "ratios": ["1/1", "9/8", "5/4", "3/2", "5/3"],
     "sources": [{ "name": "Where the numbers come from", "url": "https://…" }]
   }
   ```

   Use `cents` instead of `ratios` for tunings measured in cents. Add `"status": "unverified"` when only one source backs it, and the page will say so.
2. Write `content/my-tuning.md` (80+ words, `reviewed: false` until a person has read it).
3. Run `npm run build`. The schema check catches typos. The page, its keyboard, observations, chord matches, similar tunings, `.scl` and `.tun` files and share image are all generated.

Scales work the same way, in `data/scales/<n>-edo.json`. A MOS family can also have a note on its name, in `content/names/<family>.md` (see `names/mothra.md`); it shows on every page of that family. Generated MOS scales come from `data/scales/mos.json`. Chords are in `data/chords.json`.

## Deploying

Cloudflare Pages builds the site from this GitHub repository on every push to the production branch:

- Build command: `npm run build`
- Output directory: `dist`
- Node version: `.nvmrc` and `.node-version` pin 22.23.5. Astro 7 refuses anything older than 22.23.4, so if Cloudflare picks an older Node, add a build variable `NODE_VERSION` = `22.23.5`.
- Set up as a **Worker** (Workers Builds): the deploy command is `npx wrangler deploy`, and `wrangler.jsonc` tells it to serve `dist/` with trailing-slash URLs and `404.html`. The Worker must be named `tuning-archive`, to match `wrangler.jsonc`.

Cloudflare's build runs the gates and writes the sitemaps, but it doesn't run the tests. Run `npm test` and `npm run test:e2e` locally before pushing. After a local build, commit `data/lastmod.json` so sitemap dates stay stable.

## Launch setup steps for Steve

These need your accounts, so the build agent didn't do them.

1. **Cloudflare account.** Sign up at dash.cloudflare.com (the free plan is fine).
2. **Add the site.** In Cloudflare, choose *Add a domain*, enter `tuningarchive.com`, and pick the Free plan. Cloudflare shows two nameservers.
3. **Namecheap nameservers.** In Namecheap, go to *Domain List → tuningarchive.com → Manage → Nameservers*. Choose *Custom DNS*, then paste the two Cloudflare nameservers. The change can take up to a day to spread. Cloudflare emails you when it's active.
4. **GitHub repository.** The code is in `snelltheta/tuning-archive`. Merge the build branch into the branch you want to publish (usually `main`).
5. **Connect Pages.** In Cloudflare, go to *Workers & Pages → Create → Pages → Connect to Git*, then pick the repository and the production branch. Set the build command to `npm run build` and the output directory to `dist`. Save and deploy.
6. **Custom domains and the www redirect.** In the Pages project, go to *Custom domains*. Add `tuningarchive.com`, then add `www.tuningarchive.com`. To send www to the bare domain, open *Rules → Redirect Rules* in the zone and create one from the "Redirect from WWW to root" template (301, keep the path and query).
7. **Search Console.** At search.google.com/search-console, add a *Domain* property for `tuningarchive.com`. Google gives you a TXT record. Add it in Cloudflare under *DNS → Records → Add record → TXT* (name `@`). Then press *Verify*.
8. **Submit the sitemap.** In Search Console, go to *Sitemaps* and submit `https://tuningarchive.com/sitemap-index.xml`. It only lists pages whose intros are reviewed, so it starts empty. Submit it anyway; Google re-reads it as pages are added.
9. **Bing.** At bing.com/webmasters, choose *Import from Google Search Console*. This brings the site and sitemap across in one step.
10. **Check on a real iPhone.** Turn the ring switch to silent and tap a key on any page. It should still play (the site asks for "playback" audio). Then drag one finger slowly along a row of keys: every key it passes should sound, all the way to the end. The automated tests run in Chrome only and can only fake both checks.

## Analytics

Counting is cookie-free and off until you turn it on in `src/site.config.ts`:

- **GoatCounter**: create a site at goatcounter.com. Set `analytics.provider` to `'goatcounter'` and `goatcounterCode` to your code (the `CODE` in `CODE.goatcounter.com`).
- **Plausible**: add `tuningarchive.com` at plausible.io, then set `analytics.provider` to `'plausible'`.

Events: `play` (page, family, button), `key` (first key per page view: page, family, input type), `link_follow` (from, to, link type), `download` (page, file type), `midi_on` (page), `search` (query length only), `app_click` and `app_signup` (page). No email address or search text is ever sent.

## The app card

Each page shows "A fuller app is coming" with an email sign-up. Until `signupFormAction` in `src/site.config.ts` is set to a form service's address (for example a Buttondown or Formspree endpoint), the form sends nothing. It just says sign-up isn't open yet. When the app exists, fill in `appLink`, and a store badge appears on the pages of tunings it supports.
