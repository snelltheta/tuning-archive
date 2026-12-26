# Decisions

Choices made where the build spec was silent or left an option open. One line each, newest at the bottom of each section.

## Data and math

- **EDO records are generated.** `pipeline/generate-edos.ts` writes all 68 EDO records (5 to 72) into `data/tunings/edo.json`; rerun it only to change the range or the aliases.
- **Root pitch.** A4 = 440 Hz. In an EDO, step 0 is C4, placed so that A (three best fifths up, octave-reduced) is exactly 440 Hz. This gives 261.63 Hz in 12 EDO and 263.09 Hz in 31 EDO, matching the 31 EDO app.
- **Root pitch of other tunings.** 12-note tunings rooted on C put their own A on 440 Hz. Tunings whose tonic is named (maqam Bayati on D, Sikah on E half-flat) start at that note's 12-note pitch, with half-flat and koron taken as 50 cents down. Everything else starts at 12-note middle C (261.63 Hz).
- **Nearest-ratio list.** Every ratio from 1/1 to 2/1 whose odd limit is 15 or less. Ties go to the ratio with the smaller numerator × denominator.
- **Harmonic errors.** In an EDO, the error of the nearest step to each harmonic. In other tunings, the nearest step measured from the root (step 0), not from every note.
- **Best fifth and third of non-EDO tunings** are the steps nearest 3/2 and 5/4 above the root. "Similar tunings" uses these with plain Euclidean distance; ties go to the smaller tuning.
- **Similar tunings may include multiples.** 62 EDO has exactly the same fifth and third as 31 EDO, so it is listed as similar. This is true and kept simple.
- **Chord matching.** A chord matches when each note, measured from the chord's root, has a step within the chord's tolerance. In non-equal tunings every step is tried as root and the root with the smallest worst error wins. The worst (largest) error is the sort key.
- **Chord tolerances.** 15 cents, as in the spec's example. The two big chords (otonal hexad, Orwell tetrad) use 20 cents, since they have more notes that must all fit.
- **Chord in a scale.** A chord is in a scale when, on some scale degree, all its steps (from the tuning's match) are scale degrees.
- **MOS scales.** For each featured EDO, `data/scales/mos.json` names its main generators. The pipeline makes every MOS of 5 to 12 notes from them, except a MOS with n − 1 notes (the whole tuning minus one note). A MOS that is a mode of a named scale doesn't get its own page; the named scale gets the MOS name (for example "Meantone[7]") and pattern ("5L 2s") as other names.
- **MOS mode.** A MOS page uses the mode made by stacking the generator upward from the root (the brightest mode for a fifth or a third generator).
- **Generator names.** MOS pages are named after the temperament family the generator belongs to in that EDO: Meantone (12, 19, 31), Superpyth (17, 22), Pythagorean (41, 53), Mohajira, Magic, Kleismic, Porcupine and Orwell.
- **Scale count.** Wave 1 has 74 scale pages (49 named and 25 MOS) rather than "about 100". Adding scales is a data change.
- **Primary parent.** A scale's breadcrumb goes through its smallest direct parent (ties by name), which gives Meantone[19] › Meantone[12] › Major › Pentatonic.
- **Modes.** Wave 1 shows modes on the scale page (each playable). Diatonic and pentatonic modes get their usual names (Dorian, minor pentatonic and so on). Separate mode pages wait for wave 2.
- **Note names.** 12 EDO uses C C# D Eb E F F# G Ab A Bb B. 31 EDO uses the app spec's table (‡ = half-sharp, d = half-flat). Other EDOs that have a working diatonic (the hex layout rule applies) use sharps and flats plus ups (^) and downs (v). The spelling with no double sharps, no octave wrap-around and the fewest ups wins. EDOs where the layout rule falls back (5, 7, 8, 10, 13 and others) show step numbers only.
- **Historical temperaments are stored two ways:** as `cents`, and as the list of tempered fifths that rebuilds those cents. A test checks that they agree, so the site's own math confirms them.
- **Pythagorean and meantone wolf.** The chain runs from E♭ to G♯, so the wolf fifth is G♯–E♭.
- **Young's temperament** is Young's second temperament (1799): the six fifths C–G–D–A–E–B–F♯ are each narrowed by 1/6 of a Pythagorean comma.
- **Maqam data.** Each Arabic maqam has one documented just version on its world page, built from the usual ajnas (tetrachords) with simple ratios. The 24 and 53 EDO scale pages are the nearest steps to that just version, and a test checks this. All maqam, Persian and gamelan records are marked `unverified` until a second source is checked.
- **Persian dastgah** use the quarter-tone (24-tone, Vaziri-style) positions, with koron taken as 50 cents flat. They are labelled as one documented version.
- **Slendro and pelog** are single example sets of cents, labelled "one documented example". Real gamelan sets differ.
- **Thai 7 EDO** is the 7 EDO page, which lists "Thai 7-tone equal tuning" as another name and also appears in the World index. A separate page would be a near copy.
- **.tun format.** AnaMark v1 with an `[Exact Tuning]` section; MIDI note 60 = step 0. Scale Workshop imports the .scl files (checked by a test with SonicWeave, the library Scale Workshop uses for parsing). Its .tun importer only reads the newer "functional" format, so use the .scl there.
- **New historical temperaments are computed from their fifths.** Third-comma, 2/7-comma and fifth-comma meantone, Werckmeister IV and Kirnberger II store the tempered fifths and the cents those give (`centsFromFifths`); a widened fifth has a negative fraction (Werckmeister IV's G♯–D♯ and E♭–B♭ are "-1/3"). Ramos's monochord is stored as ratios from one modern reading and marked unverified, as is Kirnberger II.
- **New maqams follow the existing just readings.** Nikriz, Hijazkar, Suznak, Nawa Athar and Athar Kurd reuse the site's existing just readings of the ajnas: 16/15 and 5/4 for Hijaz shapes, 27/22 for Rast's neutral third, 45/32 for a raised fourth, 27/16 and 9/5 for Nahawand on the fifth. All are marked unverified. Dastgah Homayun uses the same 24-tone grid as the other dastgahs (koron = 150 cents). The Chinese pentatonic is the gong mode of the five tones from a chain of pure fifths (sanfen sunyi).
- **No new gamelan or Thai tunings.** Measured slendro and pelog sets differ from one gamelan to the next, and there was no second documented set to add with confidence, so the site keeps its one labelled example of each. Thai music is covered by the 7 EDO page, which is also listed under world tunings.
- **Turkish makams sit in 53 EDO.** Turkish Rast, Uşşak and Hüseyni use the Arel-Ezgi-Uzdilek step sizes in Holdrian commas (one comma = one step of 53 EDO) and are marked unverified, because performers intone by ear.
- **More tuning observations.** Pages for tunings other than EDOs also list their steps in order, where the smallest step falls, which 12-note scale the notes round to (if any), and which other tuning with the same number of notes is closest note for note. Without these, maqams that differ in a single note (Nawa Athar and Athar Kurd) shared most of their computed facts.
- **MOS families can list their sizes.** A `mos.json` entry may give `sizes`, and only those sizes get pages. Without it every MOS size from 5 to 12 notes gets one. Newer families use it so that only the sizes people actually use (Miracle[10] and [11], Negri[9] and [10], …) become pages, not every step of the chain.
- **MOS sizes above 12.** When a `mos.json` entry lists `sizes`, sizes above 12 notes are allowed too (Mothra[16] in 31 EDO). Without a list the default stays 5 to 12.
- **Name notes for MOS families.** A file `content/names/<family>.md` (for example `names/mothra.md`) adds a "Why it's called …" section to every scale page of that family, under the intro. Its heading comes from the file's `title`. It is reviewed like the intros, but gate 3 only looks at each page's own intro.
- **More scale observations.** Scale pages also say how many notes sit within 15 cents of a 12-note pitch, how many notes have a near-pure fifth above them inside the scale, and the interval the scale holds most often. MOS pages also give the large step as a multiple of the small one. These differ from one size of a MOS to the next, so sibling pages such as Porcupine[7] and Porcupine[8] in 15 EDO each keep at least five facts of their own (gate 2).

## Sound and keyboards

- **Keyboards are drawn at build time** as SVG, so they show with scripts off; a small web component wakes them up for sound. One function (`src/lib/keyboard-svg.ts`) draws them both at build time and in the keyboard tool's picker.
- **Hex keyboard size.** 12 columns and 5 rows on tuning pages (step 0 in the second row from the bottom); 16 columns and 7 rows on the full-screen keyboard tool.
- **No scale lock.** Unlike the app, notes outside a scale are dimmed but still play, because the site is for exploring.
- **Key colours** follow the app's hue rule (hue = 360 × step class / n), but darker (lightness 32%), so white labels pass contrast checks.
- **Piano keyboard** covers two octaves plus the top C. **Step keyboard** alternates steps between a lower and an upper row like a staggered piano; it shows two periods for tunings of 12 notes or fewer, and one period for larger ones.
- **Computer keys.** On the keyboard tool, the four rows of letter and number keys play the top four keyboard rows.
- **Play speed.** A scale plays up and down with each note lasting 6 s ÷ number of notes, kept between 80 and 300 ms. A chord sounds for 1.5 s.
- **Compare with 12-note sits with the chords, not in the Play bar.** Each chord a tuning or scale page lists has two matching buttons, "▶ 31 EDO" and "▶ 12-note", because a tuning has many triads (major, minor, subminor, neutral, …) and each differs from 12-note in its own way. Each button plays only its own chord, all notes at once (1.5 s), on the same root, and turns into Stop while it plays. (Earlier versions played one chord and then the other from a single button; Steve asked for one button each.) Tunings with names over 12 letters say "▶ This tuning", so the row fits a phone. 12 EDO pages have just a ▶. A scale page also has "▶ Scale, then its nearest 12-note version" under its intervals table when every note rounds to a different 12-note key. Chord pages have "▶ Just version" and "▶ 12-note version" under their table. A whole tuning is never compared note for note: 31 notes have no 12-note partners.
- **Fingers use touch events.** On touch screens the keyboard follows each finger with touch events (`touchstart`/`touchmove`, not passive, default prevented) instead of pointer events. Touch events stay with the finger for the whole drag, whereas iOS Safari can cancel a touch's pointer events partway through a glide, which stopped notes after the second key. Mouse and pen still use pointer events.
- **Pressed keys change colour, not filter.** Each key carries its normal and pressed fill as CSS variables. A pressed hexagon turns brighter, gets a white edge and shrinks slightly. The earlier `filter: brightness()` could be drawn over the key's bounding box on phones, which showed as a rectangle around the hexagon.
- **Pitch circle.** Every tuning and scale page has a circle of its notes, drawn at build time as SVG, with the root at the top. "By pitch" places notes by cents, with grey ticks for the 12 piano notes when the period is an octave, and joins a scale's notes into a shape. The second view orders notes by a chain of generators: the scale's own generator for MOS scales, otherwise the fifth (when it is coprime with the EDO size). On 12-note historical tunings each tempered fifth is labelled with its size against a pure fifth, and a fifth more than 15 cents off is marked as a wolf in red. Notes light as they sound, from any play button or keyboard, and tapping a dot plays it. EDOs whose fifth isn't coprime with the size (such as 24) get the pitch view only.
- **Voice stealing.** With ten notes held, a new note takes the oldest held note's voice (5 ms fade).
- **Short release, no ringing tails.** A released note fades in 80 ms, and any tail still fading is cut to 15 ms as soon as a new note starts. A longer tail (it was 400 ms) rang under the next note, and two notes a few cents apart beat against each other, which sounded like reverb and warble. Peak level is 0.12 per voice so a six-note chord stays below clipping.
- **iPhone ring switch.** `navigator.audioSession.type = "playback"` is set when the first AudioContext is made. A test checks this with a stand-in for the API; a real iPhone check is in the README's launch checklist.

## Pages, links and text

- **Intros are drafts.** All 218 intros in `content/` were drafted by the build agent and start unapproved. Under gate 3 these pages stay noindex until Steve reads and approves each one (originally a `reviewed: true` front-matter line; now the review page, see below). Facts in the drafts come from the computed data or from well-known history; anything shaky is worded with care ("often linked with", "one documented example").
- **Concept pages** have 330–450 words, plus two or three `<interval-demo>`/`<chord-demo>` elements each. With scripts off, each demo shows a sentence saying what it plays.
- **The 12-link limit** covers lists of links (`ul.links`). Data tables, such as the family indexes and the chord match tables, are exempt, because a table row is data rather than a link list. Mode lists hold buttons, not links, so they don't count.
- **Click depth.** Home links to every family hub, and the hubs list every page in their family, so every page is 2 clicks from home. `tests/built.test.ts` checks for 4 clicks or fewer, and postbuild fails the build if any page is further.
- **Thai 7 EDO** stays at `/edo/7/` and is listed in the World hub, rather than having a second page.
- **Compare links** use query strings (`/compare/?a=31-edo&b=12-edo`). The compare page is one indexed page, and the query only preselects the two tunings.
- **Keyboard page** counts as a hub, with intro `content/hubs/keyboard.md`.

## Quality gates

- **Where gates run.** `pipeline/postbuild.ts` runs after `astro build` and reads the finished HTML. It scores every page, adds `<meta name="robots" content="noindex">` to failing pages, writes `reports/quality.md` (and `quality.json`), and writes sitemaps from the pages that pass. Pagefind runs after postbuild and indexes every page, drafts included, so search on the site still finds them.
- **Which gates apply.** Tuning, scale and chord pages: all six. Concept pages: 1, 3, 4 and 5 (they have demos rather than computed observations, and no unverified data). Hubs: 3 and 5.
- **Gate 1 (plays)** is checked two ways: postbuild checks the HTML for a Play bar with notes (or demos on concept pages), and `tests/e2e/plays.spec.ts` clicks Play on every gated page and waits for a note.
- **Gate 2 (observations)** counts observations that no neighbour repeats word for word. A neighbour is any page of the same type that the page links to. Comparing against every page on the site was too strict: common facts such as "It plays none of the site's chords" legitimately recur.
- **Gate 3 (intro)** counts words in the Markdown body, and needs an approval in `data/review.json` that matches the current intro.
- **Gate 4 (near copy)** compares intros only, using word 3-gram Jaccard similarity, against every other intro of the same type. Over 0.8 fails. Comparing whole pages would flag every page, since the templates are shared.
- **Gate 5 (connects)** needs a link up (breadcrumbs count) and at least 3 sideways links. Chord links and concept links count as sideways. Hubs need a link up (except home) and at least one link down or sideways.
- **Gate 6 (labelled)** checks that pages whose record has `unverified: true` show an "unverified" label.
- **Gate 2 neighbours share type and family.** Ptolemy's intense diatonic (just intonation) and the just version of maqam Ajam (world) are the same tuning, so their computed facts match. Each page now says so ("… has exactly the same notes, filed under …"). Neighbours are compared within their own family, so the two pages no longer cancel each other out. A scale with exactly one more note than a scale inside it now names the added note, for example "Compared with Porcupine[7], it adds one note: step 21 (B)". With these changes every page passes gate 2.
- **MOS mode.** A generated MOS scale is shown in the mode (chain start) that holds the most named scales of its tuning, so Meantone[12] in 19 EDO contains its Major scale. Before this change, the chain always started at 0.
- **Sitemap lastmod** comes from a hash of each page's title and main content, stored in `data/lastmod.json`. Commit that file after a local build. A Cloudflare build that finds a changed hash uses the build date.

## Search, SEO, MIDI and analytics

- **Titles stay within 60 characters.** Six pages have names too long for the title format. They use a shorter name in the title only (`TITLE_NAMES` in `src/lib/pages.ts`), for example "12-note 5-limit just tuning" and "Pythagorean dominant 7th". The page heading keeps the full name. The build fails if any title is over 60 characters.
- **SEO checks** run in postbuild and fail the build on: a duplicate title or description, a description over 155 characters, a missing or wrong canonical, more or fewer than one h1, a missing `lang="en"`, a missing share image, or BreadcrumbList data that breaks schema.org's required fields (context, ListItem, positions, names, absolute URLs, last item is this page). Pages with fewer than 150 visible words fail gate 3, so they are noindexed instead of failing the build.
- **Structured data** is BreadcrumbList on every page except home. It is checked against schema.org's required fields by `pipeline/seo.ts`. Google's Rich Results Test can't run here (no network access to Google), so Steve may want to paste one page into it after launch.
- **Share images** are drawn by `pipeline/share.ts` with resvg. Each one shows the page's own keyboard (taken from the built HTML, with its notes lit), the name and the summary sentence. Images are cached in `.cache/share` by a hash of their SVG. The font is Inter, kept in `pipeline/fonts` under the OFL, so builds don't depend on system fonts.
- **Search** uses Pagefind on every page, including drafts that are noindexed for search engines. The `search` event sends only the query length. An earlier draft also sent the number of results, and that was removed.
- **MIDI out** uses Web MIDI. Each note gets its own channel (channel 10, for drums, is skipped), tuned with pitch bend. The bend range is set to ±2 semitones with RPN 0 on every channel when an output is chosen. With 15 notes held, the oldest is stolen. The switch stays hidden in browsers without Web MIDI (Safari, iPhone).
- **Analytics** goes through one `track()` function. It sends to GoatCounter or Plausible when `site.analytics` names one, and does nothing otherwise. Tests use a stub `window.goatcounter`. Event fields follow the spec. The sign-up email address is never sent to the counter, and a test checks this.

## Polish and hand-off

- **Measured results.** Lighthouse (mobile, 30 pages): performance 100, accessibility 100 and best practices 100 on every page. SEO is 66, only because every page is still noindex until its intro is reviewed. Details are in `reports/lighthouse.md`. JavaScript is 8.9 KB gzipped for the whole site; the heaviest page loads 5.7 KB. A clean build takes 12 seconds.
- **Incremental builds** weren't needed: a full build is fast, so only the share images are cached.
- **No CI workflow** was added. Cloudflare builds on push and runs the gates. The Vitest and Playwright suites run locally (see the README). A GitHub Actions workflow can be added later if wanted.
- **`npm run preview`** uses `tests/serve.mjs` instead of `astro preview`, which runs as a background daemon in Astro 7. The script serves `dist/` the way Cloudflare does: trailing-slash redirects and `404.html`.
- **The iPhone ring switch** is tested with a stubbed `navigator.audioSession`. The real-device check is step 10 of the launch steps in the README.
- **Not done, needs Steve:** everything in the README's launch steps (Cloudflare, nameservers, Search Console, Bing), reviewing the 218 intros, choosing an analytics provider, and a sign-up form address.

## Citations and fact-check

- **Citations live in each intro's front matter.** `cite: { key: { name, url, for } }`, with `[^key]` written after the claim it supports. The build numbers them by first use, links each superscript to a numbered list under References, and fails if a marker names an undefined key or a non-https URL. On a scale page, the intro and the name note share one numbering, merged by URL. Sources a page lists in its data but doesn't cite in the text still appear, under "Further reading".
- **The Scala archive is used to check numbers, not as a source of data.** sources.json says not to import from it until Steve has asked the maintainer. Comparing our computed cents with its files, and citing the archive when they match, imports nothing. The one exception is pelog: its old numbers matched no source, so they were replaced with Kunst's published average. That average is a measurement from a 1949 book, cited through the archive's file.
- **Sources reached:** Wikipedia (fetched slowly, with an honest client name), Maqam World and the Scala archive (both added to the environment's allowed hosts with Steve's approval). The Xenharmonic Wiki's server refuses automated requests, so it was not used. Claims only it would support are listed as unverified in `reports/fact-check.md`.
- **Unsourced colour was cut, not cited.** Lines like "popular in film music" or "harpsichord players use it today" were removed where no source supported them, instead of being kept unmarked.
- **Counts that go stale were removed from prose.** "Matches all 25 chords" and "seven temperaments" were out of date as soon as pages were added. The computed lists on each page carry those numbers instead.
- **Intros stay unapproved.** The fact-check corrects and cites; it doesn't replace Steve's read.


## Full-screen keyboards

- **Every keyboard has a Full screen button,** in a bar above the keys so it never covers one. Without JavaScript it stays hidden.
- **Android Chrome and desktop browsers** use the browser's real full screen on the keyboard and ask for landscape (Android grants this only in full screen; elsewhere the request fails quietly). Escape, the back gesture or Close leaves.
- **iPhone Safari** won't put anything but a video in full screen, so there the keyboard fills the window as a fixed overlay. Page scroll, pull-to-refresh and zoom are blocked behind it. Steve asked that iPhones degrade gracefully, and this is that.
- **A phone held upright turns the keyboard a quarter turn in full screen,** so it runs the length of the screen, with a "hold your phone sideways" hint. An iPhone can't be locked to landscape, and the rotation makes keys about half again as big as fitting the keyboard across the width. Touches still land on the right key, because the browser hit-tests through the rotation; a test checks every key's centre.
- **The screen stays awake** in full screen (Screen Wake Lock, where supported).
- **On phones the keyboard runs edge to edge on the page too,** and may take up to 60% of the screen height, so keys are bigger even outside full screen.

## Review page and review state

- **Review state lives in one file: `data/review.json`.** It holds one line per page: approved or flagged, the time, an optional note, and a fingerprint of the intro. The fingerprint is a SHA-256 of the text with trailing spaces normalised, plus its citation sources. Front-matter `reviewed:` lines were removed from all 282 intros; the build stops if one comes back, so state can't split between two places. Before the change none of them was `true`, so no approval was lost.
- **The build reads it and never writes it.** An approval counts only while its fingerprint matches the current intro. When an intro changes (a fact fix, my regenerations), only that page drops to "changed": the record and note are kept, and the review page says it changed after approval. `tests/review.test.ts` checks this, and that a full pipeline run leaves the file byte for byte as it was.
- **Saving uses the site's own Worker, not a Pages Function.** The site is deployed as a Worker with static assets (Workers Builds), so `worker/index.ts` answers `/api/review` and Cloudflare serves every other file first.
  - It commits `data/review.json` through GitHub's contents API with the file's sha. If the file changed in between, it re-reads and re-merges, so concurrent saves can't drop each other.
  - A decision only touches its own page, and an older decision never overwrites a newer one.
- **Access is guarded by a shared passphrase, `REVIEW_KEY`.** It is a Cloudflare secret of at least 24 characters, compared in constant time; the Worker refuses to run with a shorter one. The GitHub token is fine-grained, for this one repository and contents only.
  - Cloudflare Access (login by email code) would be stronger, but needs setting up in the Zero Trust dashboard. It can be added in front of `/review/` and `/api/review` later without code changes.
  - The key is stored in the phone's browser, so Steve types it once per device.
- **Nothing is lost on the phone either.** Decisions go to localStorage the moment they're made, and leave only after the Worker confirms the commit. They're sent in batches (20 at once, 90 seconds after the last one, or when the page is hidden) so a full review costs a few dozen Cloudflare builds rather than 282.
- **The review page is private but not secret.** It is unlinked, `noindex`, left out of the sitemap, search, click-depth, quality and SEO checks (`PRIVATE_DIRS` in `pipeline/dist.ts`), and needs the key to do anything. Its data file `/review/data.json` contains only what's already public (intros, facts, sources, the fact-check log). Notes and decisions come only from the authenticated API.
  - The notes are in `data/review.json`, so anyone who can read the repository can read them.
- **Fact-check notes come from `reports/fact-check.md`.** The review page parses its tables and "Unverified" lists per page (`src/lib/factcheck.ts`), so the log stays the single record.

## Jargon on first use

- **Each tuning term is explained where it first appears in an intro,** in a few words or a short follow-on sentence, even if a concept page also explains it. A link alone isn't an explanation for someone reading on a phone.
- **"Wolf" got its own concept page,** since it comes up on most historical and meantone pages. That makes eleven concept pages; the Learn titles now say so.
- **Sentences may run a little past 25 words where an explanation needs it.** Steve said 25 words is a target, not a hard limit. Glosses that pushed a sentence well past it became separate sentences.
- **Each concept is linked once per page.** An intro is linked once in the pipeline and again on its page. The second pass used to link the next use of a term a second time; it now treats concepts already linked as used.


## Link previews and gaps in playback

- **Share images had black keys.** The pressed-key styling moved key colours into CSS variables, which the image renderer can't read. `pipeline/share.ts` now turns them back into plain fills, and a test checks the 31 EDO image has its coloured keys.
- **Every page now has Twitter tags and image alt text,** as well as the Open Graph tags it had. Discord, iMessage, WhatsApp, Slack and X read these.
- **Previews still need the domain to work.** The tags point at `https://tuningarchive.com`, and Cloudflare shows that zone as pending until the Namecheap nameservers are changed. Until then a link to the domain can't be fetched, so no preview shows.
- **Scales and chords are now scheduled on the audio clock.** Each note used to be started by a page timer. When the page was busy (garbage collection, the keyboard and pitch-circle lights, a slow phone), the next note started late and left a gap of silence.
  - Now a run's notes are all placed on the audio clock when Play is pressed, 60 ms ahead. The browser's audio thread plays them on time whatever the page is doing. Timers now only move the lights and MIDI.
  - Releases still end by the next note's start, so tails don't warble under the next note.
  - Live keys, fingers and MIDI work as before: a note starts when pressed.
  - The cost: a run creates all its sound nodes at once (about 360 for a 31-note scale up and down). That takes a few milliseconds.
- **Options kept in reserve, if gaps still happen on some phones:**
  - a larger audio buffer (`latencyHint: 'playback'`), which is steadier but makes live keys lag by around 50–100 ms;
  - rendering each run to a sound file first (`OfflineAudioContext`), which can't glitch but adds a short pause before playback starts;
  - dimming the lights while a run plays, to give a slow phone less work.

## Showing notes as they play

- **Notes played by any button light their key on the keyboard as they sound,** in the same pressed look as a finger. This covers the Play bar, chord rows and the pitch circle. A key is matched by pitch, within half a cent.
- **Hex keyboards show each pitch more than once.** The lit key is one of the page's scale, nearest the key lit before it, so a scale climbs across the keyboard in one line rather than jumping about.
- **The family hubs (EDOs, just intonation, historical, world) had a Play bar but no keyboard,** so they now show the demo tuning's keyboard under it.
- **The Chords hub is left as it is.** Its button plays one just chord whose pitches aren't on any single keyboard, and it plays them together rather than up and down.

## Pitch circle taps on phones

- **A tap anywhere on the ring plays the nearest note,** not only a tap right on its dot. The dots are 5–14 pixels across on a phone, smaller than a fingertip.
- **The tap area is a band around the ring,** from about a finger's width inside it to a finger's width outside. Taps in the middle of the circle do nothing, so scrolling past it is safe.
- **"Nearest" means nearest by angle,** so it works the same in the pitch and chain views. Dots stay the size they were, so the drawing doesn't change.
- **A scale's notes are joined by lines in pitch order in both views.** In the pitch view this is the polygon it had. In the fifths view it is a star: the path the scale takes through the circle of fifths. The full tuning gets no lines, since the ring itself is its path.

## Loud notes when playing fast

- **Cause: a note let go straight after it started faded out from the wrong level.** The release began from `env.gain.value`. Until the audio thread has run once, that still reads 1 (the default), not the 0.12 peak. So a quick tap faded out from about eight times too loud. Phones run the audio thread in larger chunks, so they hit it more often.
- **Fix: the release now starts from a level worked out from the note's own attack and release ramps** (`envAt` in `src/components/client/audio.ts`), never read back from the browser.
- **A limiter now sits after the volume control.** Ten notes held at once can add up past full scale. It only acts above about -3 dB, so normal playing sounds the same.
- **Checked and ruled out: one tap firing two notes.** Fingers use touch events only, and the keyboard ignores pointer events from touch, so a tap plays one note.
- **A test plays 40 very fast notes through the real audio engine and measures the output.** Before the fix the loudest moment was 1.77, which clips; a held note peaks at 0.12. After the fix fast notes peak at 0.12 too.
- **The crack on the first tap had the same cause.** On a phone the audio engine is still starting during the first tap, so the browser reports every note's level as 1.0. A note let go or slid off in that moment faded out from there: a test measured 1.51 (clipping) on the old code. With the fix it stays at a held note's level, and a second test covers it.

## Stuck notes

- **No single cause was found in the code.** A finger's note was released only when the browser reported that finger lifting. Some things on a phone stop that report: a system swipe, a notification, switching apps, or the keys being redrawn under the finger (changing tuning on the Keyboard page). When the report doesn't come, the note keeps sounding.
- **Safety nets now cover each of those.** The keyboard lets go of everything when the page loses focus, is hidden or closed, or its keys are redrawn. On every touch anywhere on the page, it also lets go of any finger the browser no longer lists as down.
- **Tests:** three of the four new tests fail on the old code and pass now. The fourth checks that a second finger still holds its own note.

## Layout after full screen

- **Likely cause: phone browsers enlarge text after the screen turns,** unless the page says not to with `text-size-adjust: 100%`. The site didn't say so (only the review page did). After a sideways full-screen keyboard turned back upright, enlarged key names no longer sat on their keys. I couldn't reproduce this on a real Android phone from here, so this is the likely cause rather than a confirmed one.
- **Fix:** the whole site now sets `text-size-adjust: 100%`. After full screen closes and the page has settled, the keys are redrawn and the keyboard is scrolled back to where it was. It used to land about 70 pixels off.
- **Test:** turns a phone-sized page sideways in full screen and back. It checks that the key names sit where they did on their keys, the keyboard is back in place, and text isn't enlarged.
- **The real cause of the screen-tall blank after full screen was a race.** Opening full screen waits for the browser, then for the phone to turn sideways. If the keyboard was closed during that wait (the Close button, or Android's back gesture), the rest of the opening still ran afterwards. Finding full screen off by then, it marked the closed keyboard as filling the window, a box a whole screen tall. That left the keyboard at the top and blank page below. Turning takes a moment, so it happened only sometimes.
  - Fix: every open and close is counted, and an opening that was closed part-way stops and undoes what it did. A full screen left behind with the keyboard closed is exited, and no full-screen class survives closing.
  - Two tests close part-way, once while the phone is turning and once before full screen began. Both failed on the old code ("kb-shell is-pseudo" left on, and the browser still in full screen) and pass now.

## No app notice

- **The "A fuller app is coming" box and its email sign-up are gone from every page,** at Steve's request. The app slot shows nothing until `appLink` in `src/site.config.ts` is set; then it shows a link and store badge as before. The unused sign-up setting and event were removed.

## Phone sweep (22 December)

- **Every page was checked at phone size, upright and sideways,** with an automated pass and screenshots of each page type. No page is wider than the screen and there are no script errors.
- **Fixed: controls too small for a finger.** The volume and cents sliders now have a 40-pixel touch area. The MIDI switch and its menu are bigger, and the empty MIDI menu is hidden. The table sort buttons are 40 pixels tall.
- **Fixed: the Compare page's pickers** split their "Second tuning" label across two lines on a phone. Each picker now sits on its own line, full width.
- **Phone held sideways, not in full screen: a slimmer page top,** so the whole keyboard fits on screen (Steve agreed). The header and nav share one row, the title and intro line are smaller, and the Full screen button sits at the right of the Play row instead of on a row of its own. The Keyboard tool puts its tuning picker on that row too. Only short landscape screens (500 pixels tall or less) change; upright phones and computers look as before.
- **The intervals table is left as it is** until Steve decides.

## Number tables lower down

- **The Steps table on tuning pages and the Intervals table on scale pages now come near the bottom,** just before the downloads and references, at Steve's request. The numbers no longer greet a newcomer straight after the pitch circle. Every column is kept, on phones too; a wide table scrolls sideways.
- **Both have lines between the columns,** a frame, and light banding on every other row.
- **On scale pages, the "Scale, then its nearest 12-note version" button and the staff notation stay near the top,** under the step pattern. They are for hearing and reading the scale, not numbers.

## Pitch circle plays like a keyboard

- **A finger on the ring sounds the nearest note for as long as it stays down.** Dragging moves it from note to note, snapping to the nearest by angle. Several fingers play several notes. Mouse and pen work the same way. This replaces the short fixed-length note a tap used to play.
- **A note starts only from the ring band** (about a finger's width either side of it). A touch that starts in the middle or outside is left alone, so the page still scrolls from there. Once a finger holds a note, it keeps snapping wherever it moves, until it lifts.
- **The keyboard's safety nets apply here too:** everything is let go when the page loses focus or is hidden, or the view switches, and fingers the browser no longer lists as down are dropped. Notes go through the same synth, so the loud-note fixes cover it.
- **Notes held on the circle also light the keyboard's keys,** like any other note that sounds.
- **Pressing Play no longer moves anything.** The "Playing up and down" status took a new line on phones, upright and sideways, and pushed the keyboard down. It is now read out by screen readers only; the lit keys show what's playing. A test checks the keyboard stays put on phones and computers.
- **The circle plays only after "Play the circle" is pressed** (Steve's idea). Before that, a scroll that starts on it scrolls the page as usual. While it's on, the drawing has a purple frame. Any touch on it plays (snapping to the nearest note from anywhere, not only the ring), and the page can't scroll or zoom from it, so a drag that reaches the edge of the ring no longer starts a scroll. "Done playing" turns it off, and so does scrolling the circle out of view.
- **Crowded circles name every note in tiny type,** staggered in two rings past 53 notes. A sounding note's name grows on the ring, and also shows large in the middle of the circle, where a finger doesn't cover it. Steve suggested enlarging the name near the note; the middle is added because on a phone the finger sits over the note.
- **Each side of a scale's shape shows how many steps it spans** (pitch view, scales up to 16 notes), and every corner has its note name. Steve asked for each part of the shape to be labelled; the corners were mostly named already, so the sides got step counts. The fifths view's star stays without side numbers, since its lines cross.
- **"Play the circle" sits in the middle of the circle** (Steve's request). While playing it disappears, since the middle then shows the sounding note's name and a dragging finger crosses it. "Done playing" appears in the button row above the circle instead, out of the way of a finger. A swipe that starts on the middle button still scrolls the page.

## Mouse drags across the keys

- **Cause: a mouse drag forgot the button was down when it crossed a gap between keys.** The hex keyboards and the two-row step keyboards have small gaps between keys, so a drag stopped after the first note or two. The piano keyboard has no gaps, so it worked. Touch was not affected: a finger is picked up again on the next key.
- **Fix: the button stays held across gaps,** and the next key reached plays. Releasing the button, or the safety nets, still let go as before.
- **Test:** a real mouse drag across five keys on a hex, a piano and a step keyboard must sound every key in order. The hex and step cases failed on the old code. The pitch circle was checked with a mouse too and already worked.

## Note names that didn't fit, and Play on the Keyboard page

- **Long names now fit their keys.** The step keyboards drew every name at one size, so "B half-flat" spilled over the next keys. Half-flat is now written "½♭" (both characters are in the standard fonts on phones and computers), a two-word name such as "A koron" goes on two lines, and anything still too wide is drawn smaller. Hovering a key shows its full name. A test checks every key of every tuning.
- **Play follows the tuning picked on the Keyboard page.** The Play button read its notes once, when the page loaded, so it kept playing the first tuning. It now reads them each time it's pressed, and picking another tuning stops anything still playing.
- **Mouse drags, slow or fast:** a slow drag with pauses between keys plays every key too. Fast drags sometimes got further before the fix because the mouse could jump over a gap between keys without the browser reporting a position inside it.

## Typing keys play the keyboard

- **Every keyboard on the site now plays from the computer's keys,** not only the Keyboard page's. When a page has more than one, the last one played with the mouse listens; otherwise the first.
- **Keys go by physical position, not the letter,** so the shape is the same on AZERTY, QWERTZ, Dvorak and others. The old version went by letter: wrong on those layouts, and Shift between press and release could leave a note on.
- **Hexagon keyboards (EDOs): the four rows of typing keys are the bottom four rows of hexagons.** Typing rows are staggered much like hexagon rows, so neighbouring keys play neighbouring hexagons, the way isomorphic hex players such as Hexatone and the Terpstra web app do it. The root is on Q on the Keyboard page.
- **Piano keyboards (12-note tunings): the tracker and DAW layout** most computer-keyboard players know. The Z row is the white keys and S D G H J the black keys; Q and the number row play the next octave the same way.
- **Two-row keyboards (world scales and other small tunings): Z S X D C F… zigzag up through the notes,** matching the zigzag on screen, then Q 2 W 3 E… carry on. That reaches all 25 keys of a two-octave small scale, and 22-shruti's whole octave.
- **"Show typing keys" puts each key's letter on the note it plays.** It's on by default on the Keyboard page, off elsewhere, and the choice is remembered. Chrome and Edge give the visitor's own letters; other browsers show US letters, which still mark the right positions. It appears only where there's a mouse, so phones don't get it.
- Typing in the tuning list or a search box, browser shortcuts (Ctrl, Cmd, Alt) and Tab keep working.

## Play turns into Stop; all four typing rows on small tunings

- **While its notes play, a play button reads Stop,** and pressing it stops them partway. Pressing Play again starts from the beginning. It goes back to Play when the notes end, when another button starts, or when the Keyboard page's tuning changes. The Play bar's two words share one spot, so the button keeps its width and nothing moves; small ▶ buttons become ■ and keep their width. The scale comparison reads "■ Stop · Major", then "■ Stop · 12-note", and take the width of the longer one once, when they start. The Compare page's "Play both" turns into Stop too.
- **Two-row tunings use all four typing rows** (Steve found only the bottom two did anything on Maqam Hijaz). On a small tuning, where two octaves are drawn, Q 2 W 3… play the second octave in the same zigzag as Z S X D, just as the piano's Q row does. The Keyboard page's sentence about typing keys now changes with the keyboard shown.

## Touch feedback on buttons

- **The rectangle Steve saw on Play/Stop was the phone browser's default tap highlight,** a translucent box over the button's bounds that ignores its rounded corners. It's now off for every button. Instead a pressed button darkens a little and presses in slightly, keeping its own shape. Keyboard (Tab) users still get a clear purple ring, which follows the button's rounded shape; a mouse or finger press doesn't show the ring.

## Full screen on a sideways phone

- **The Full screen button couldn't be tapped on a sideways phone** on tuning, scale, chord and family pages: the Play bar was drawn over it. That came from the change that stops Play pushing the keyboard down (the Play bar became a positioned box, which is drawn on top). The playability sweep found it.
- **Fix:** on short sideways screens the button moves up beside Play only when a Play bar really sits right above the keyboard, and it's drawn on top there. Elsewhere (the Compare page) it keeps its own row instead of landing on text.
- **Test:** on every kind of page with a keyboard, at three sideways sizes plus upright and desktop, a real tap on Full screen opens it, the button covers no text or control, and pressing Play moves nothing. The sideways cases fail on the old code.

## Keys big enough for a finger on an upright phone

- **On an upright phone (outside full screen), every keyboard is drawn so its smallest key is at least 36 px across,** about a fingertip. Before, the Keyboard page's hexagons were about 23 px and piano black keys 16 px.
- **The trade-off: fewer keys show at once,** so the keyboard runs past the edge of the screen with a slider underneath (◀ ▶) to move along it. A piano shows about one octave at a time, the big hexagon keyboard about two thirds of its width. Every note stays reachable. A slider was chosen over swiping the keyboard sideways because a swipe on the keys has to play; the slider is a normal control, finger-sized and readable by screen readers.
- **The page still scrolls past the keyboard,** from anywhere outside the keys, including the slider row. The page itself never gets wider than the screen.
- **Unchanged:** desktop, sideways phones and full screen (sideways full screen already gives keys of 36–103 px). A keyboard whose keys already fit, like Maqam Hijaz's, gets no slider.
- **Tests:** on eight pages of every kind, the smallest key is at least 35 px, moving the slider along brings every key into reach, and a tap on each plays its own note exactly once. Another test checks there's no slider on desktop, on sideways phones, in full screen, or where keys already fit.

## Note names on the pitch circle

- **Names now fit on the circle.** Long names like "E half-flat" ran across the ring and over their dot, because every name was centred at the same distance from the ring whatever its length.
- **Short forms, as on the keys:** half-flat is "½♭" and half-sharp "½♯", in every place the circle shows a name: around the ring, the tiny names on crowded circles, a pressed note's enlarged name and the big name in the middle. The full name stays in each dot's tooltip and for screen readers.
- **Each name is placed by its own width and direction,** so its edge clears the ring and its dot. The spacing allows for the enlarged pressed size, so a pressed name doesn't grow onto the ring either.
- **Neighbours no longer collide:** where lit notes sit close together (22-shruti, the generator view of big-EDO scales), a name that would hit the one before it steps a row further in, or out. As a last resort it moves to the other side of the ring.
- **The big name in the middle stays,** and gets smaller only when several long names are held at once.
- **Test:** on all 224 pages with a pitch circle, in both views, every name at normal and pressed size stays inside the drawing, off the ring and off every dot, and no two names overlap.
- **Undone (Steve didn't like the slider; he chose the small keys).** On an upright phone the whole keyboard fits across the screen again, as before, and full screen is the way to get bigger keys. The Full screen fix and the pitch-circle name fix stay.

## Key labels that seemed to move while playing

- **Steve saw labels on some keys shift slightly while other keys were played** (Android). I couldn't reproduce it here: pixel comparisons of every unpressed label before, during and after presses, at an Android phone's pixel density and on desktop, showed no change in the piano, hexagon or two-row keyboards. The browser here draws in software; phones draw with the graphics chip, which is where this kind of shimmer comes from.
- **Likely cause and fix:** while part of an SVG animates a transform (pressed hexagons shrank over 60 ms), phone Chrome moves the drawing onto a separate graphics layer and back, and text gets snapped to pixels a little differently on each. Now key shapes change size instantly (the colour still fades), the keyboard drawing keeps one steady layer, and labels are drawn at exact positions instead of snapped to pixels. Needs a check on Steve's phone.

## Octave switching for the typing keys

- **← and → move the typing keys down and up an octave,** on every keyboard type. The − and + buttons beside "Show typing keys" do the same and show where you are ("Octave +1"). Like "Show typing keys", they appear only where there's a mouse.
- **Arrow keys** don't clash with any note key and have an obvious direction. Shift+arrow, and arrows while typing in a box, are left alone.
- **How a move works:** each typing key plays the key with the same note one octave (the tuning's own number of steps) up or down, the nearest such key on screen to where it was. Letters move with it. A typing key with nothing to land on stays silent.
- **Limit:** a move is allowed while at least half the notes the typing keys play would still be on screen, or when it reaches notes they don't reach at home; at the end the button greys out. (The second part came later: with the first alone, 33 tunings, mostly big EDOs, had no move at all.) The on-screen keyboards cover two or three octaves, so there's usually one move each way.
- **A note held during a move** lets go of the key it pressed, not the new one, so nothing gets stuck.
- **A new tuning** starts back at octave 0.
- Every tuning on the site repeats at the octave. If one with another repeat is added, the move follows its period, as the steps already do.

## MIDI keyboard in

- **A "MIDI keyboard" button on every keyboard** lets a connected MIDI keyboard play it. The browser is asked for MIDI access only when someone presses it. Every input is listened to, and a keyboard plugged in later starts working without another press. Pressing it again turns it off and lets go of any held notes.
- **The button shows on every device,** phones included, because Chrome on Android supports USB MIDI. Where the browser has no Web MIDI (Safari, iPhone), pressing it says so plainly and names the browsers that work. If access is refused, it says how to allow it.
- **Mapping: middle C (MIDI 60) plays the tuning's first note, and each MIDI key is one step of the tuning.** On 12-note tunings that's an ordinary piano. On bigger tunings (31 EDO, 22 shruti) it takes as many keys as the tuning has notes to climb an octave, but every note is reachable without menus, and it's the usual way microtonal software maps a plain MIDI keyboard. On 5- or 7-note scales the black keys are scale notes too rather than gaps; each key is still the next note up.
- Notes beyond the keys drawn on screen still sound, an exact octave from the same step on screen. Notes on screen light up as they play.
- **Sustain pedal** (CC 64) holds notes until it lifts. All-notes-off and all-sound-off messages let go of everything. Any MIDI channel plays. Velocity isn't used yet: the synth plays every note at one level.
- **The keyboard last played** (by mouse, touch or this button) gets the notes, as with typing keys. A new tuning lets go of held notes.
- **Tested** with a stand-in MIDI device in the browser tests: no access asked until pressed, the mapping on 31 EDO and a 12-note piano, lit keys, note off and velocity-0 off, sustain, far notes, turning off, a new tuning, and the no-MIDI message. Not tested with a real MIDI keyboard.

## Pressing at the edge of a key

- **Steve reported keys pressing and unpressing rapidly at the edge.** Pressed hexagons and two-row keys are drawn at 94% size, and touches went by the drawn shape. A finger just inside the edge lost the key as it shrank, let go, and pressed it again as it grew back: three or four notes from one press. Piano keys don't shrink, so they were steady when held still.
- **Touches and clicks now go by an unseen shape in the key's full size,** which never changes. The shrink is only for looks. The shapes are added in the browser, so pages don't get heavier.
- **A held key keeps its finger or mouse until it's a few pixels past the edge** (12% of the key, 4 px at most). A finger trembling right on the line between two keys used to flutter between them, on the piano too. Now the note changes once.
- **Found on the way: Chrome on Android gave touches at the very top edge of the keys to the button above** ("Full screen", "MIDI keyboard"), because it looks for the nearest tappable thing and didn't count the keys as one. An empty click listener on the keyboard settles it.
- **Tests** (`tests/e2e/edges.spec.ts`): all three keyboard types, in and out of full screen, with a mouse and with a finger on an upright and a sideways phone.

## Every note of every EDO has a key

- **Steve reported that the highlighted keys on 72 EDO made no sense and didn't show up correctly.** The hexagon grid moves by a semitone to the right and a whole tone up-right, both built from the EDO's fifth. In 72 those are 6 and 12 steps, so the grid only ever reached every sixth note: 12 of 72, each drawn several times. During Play only one note in six lit a key, and the outlined Cs repeated in five places.
- **Which EDOs:** the moves shared a factor in 24, 34, 36, 38, 44, 48, 51, 52, 54, 57, 58, 60, 62, 66, 68 and 72. On other EDOs from 20 up, the moves reach every note but the grid on tuning pages stopped short of a few between the root and its octave.
- **Rule now:** if the moves can't reach every note, right is one step and up-right stays a whole tone. On 72 EDO each row runs note by note, each row up is about a whole tone higher, and there are two outlined Cs, an octave apart. EDOs whose moves work keep the layout in the spec, 31 and 53 included.
- **Rows:** the grid has the rows it needs to show every step from the root to its octave: the usual 5 (7 on the Keyboard page) where that's enough, else the fewest that work, up to 9. 65, 67, 69 and 70 EDO would need 10 or more, so they use the one-step layout too.
- **Never more columns,** so on an upright phone the keys keep their width and the keyboard gets a little taller instead. On a sideways phone outside full screen, where height is short, the tallest grids have smaller keys (72 EDO 28 px, 53 EDO 22 px, against 39 px on 31 EDO); full screen makes them 54 and 42 px.
- **Typing keys** play four rows starting no more than two below the root's. On the biggest EDOs an octave is more rows than that, so some notes in the upper part can only be played by touch, mouse or MIDI, even after moving an octave.

## Long scales clicked out on a phone

- **Steve heard the audio click out when playing scales, only on long ones** (Android phone).
- **Likely cause: too much work for the audio engine.** Since scales went onto the audio clock all at once, each note had its own oscillators, filter and gain, all made when Play was pressed. The browser processes every one until its note is over. 72 EDO up and down made 726 parts, 12 EDO 126. Measured by rendering the page's own Play, the first half second of 72 EDO took 7.4% of real time on a fast computer, against 1.4% for 12 EDO. A phone is several times slower and shares its processor with the page, so it can run out of time and leave holes in the sound.
- **Not reproduced:** the test computer is fast enough that neither version dropped out. The waves themselves had no clicks, gaps or overload before or after, so the load is what fits "only long ones".
- **Fix: a scale's notes take turns on two voices** (`takeTurns` in `src/components/client/audio.ts`), whatever its length. A voice changes pitch only once its last note has faded to nothing. Chords have one voice per note. Any scale is now 12 parts and about 0.8% of real time from start to end. The notes' timing, pitch, level and fades are the same.
- **Pressing Play also takes less time,** so a slow phone is less likely to start the first notes late: at a sixth of the computer's speed, 72 EDO took 52 to 65 ms before, against a 60 ms head start.
- **Stop fades the whole run through one gain** and leaves the voices alone until they're silent. Rewriting a sounding voice's schedule sometimes makes the browser put out one wrong sample, a faint tick: 8 in 440 stops before, none in 440 now.
- **Keys played by hand are unchanged.** They still use one voice each and still end by rewriting their own fade.

### Second round: the page's drawing starved the sound

- **Steve still heard it after the change above.** This time dropouts were reproduced first: the browser was held to 10% of one processor core and its own count of audio dropouts (`AudioContext.playbackStats`) read over a whole Play, on a phone-sized page.
- **Cause: lighting the keys.** Playing 72 EDO dropped out 95 times (nearly a second of sound lost), 53 EDO 80 and 31 EDO 59. With the lights off, or the keyboard hidden, 72 EDO had none; hiding only the pitch circle barely helped. Every change to a key redraws the whole keyboard, and the 60 ms colour fade made each change several redraws. Long scales change notes fastest, so they redrew without a break. The build before the first round dropped out 543 times on 72 EDO, so that fix was real but not enough.
- **Fix 1: one redraw a note.** Keys change colour at once, with no fade, and a key's light goes out in the same redraw that lights the next.
- **Fix 2: Play has its own AudioContext with a 40 ms buffer** instead of the smallest one, about 10 ms. Keys played by hand keep the smallest, so they still sound at once. This makes two contexts on a page where both are used.
- **Result:** no dropouts on 31, 53 and 72 EDO in the same test. Buffers of 25, 40, 55 and 80 ms all gave none; 40 leaves some margin for longer stalls on a real phone.
- **How much margin:** repeated the next day on a slower test machine, the same 10% setting gave from 0 to 14 dropouts a run, about 3 on average, with three browsers running at once. With one or two running, and at 15% and 20% of a core, it gave none. A longer buffer is the next step if a phone still drops out.
- **Cost:** the first note is due about 0.1 s after the press, plus the time the phone takes to put it out, and Stop goes quiet a little later. An 80 ms buffer makes both longer.
- **The lights wait for the sound to get through that 40 ms buffer.** At first they waited for the browser's own figure for how long sound takes to reach the speaker (`outputLatency`), up to half a second. Steve then saw the lights come about half a second late on some scales. With that figure faked at 0.5 s or more, the lights came 0.6 s after the press while the sound was still due at 0.1 s. The figure can still be 0 on a page's first Play, which would explain "some". It's no longer used, so on Bluetooth the lights run ahead of the sound, as they did before.
- **Noticed, not changed:** the level dips between notes, 3 to 10 dB on 72 EDO, and unevenly, because two notes 17 cents apart partly cancel as one hands over to the next. Shorter scales dip as much or more but far less often. If long scales still sound choppy with no dropouts, this is the next thing to look at.
