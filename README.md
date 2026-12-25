# NPCWire.com: a multilingual guide site and the system behind it

[NPCWire.com](https://npcwire.com) is an unofficial GTA 6 guide site in English, Spanish and German. It compares what other
guides say, settles contradictions between them, and publishes the result as short guides, checklists and open data files.
I built and run it alone, from the first line to the daily routine. The domain was bought and the site went live on the same day,
18 November 2026.

- **More than 250 indexable pages** in three languages, fully static, served by a Cloudflare Worker
- **Seven interactive tools:** ending planner, mission checklist, 100% tracker, collectibles checklist by area, cheat code finder,
  price calculator for selling stolen goods, and a solver for one of the game's puzzles
- **Code database:** 55 safe, door and garage codes, each with the number of published lists that agree on it (six lists compared)
- **Fact-check page:** 45 contradictions between guides, each with a verdict
- **Open data:** codes, cheats, missions, weapons, prices and fact checks as CSV and JSON

> **Built with Claude Code.** I designed and run the site with an AI coding assistant: it writes and refactors code under my
> direction; I review, decide and own what ships. On the content side, guides are written from the compared sources, AI tools help
> with the draft, an editor is responsible, and nothing is tested in the game by us. The site says so to its readers.

This repository is a **showcase**: how the system works, and real pieces of it as readable samples. The site source stays private.

**Contents:** [the system](#the-system-in-one-picture) · [newsroom](#1-the-newsroom-feeds-to-phone-in-five-languages) ·
[publishing today](#2-publishing-today-one-page-at-a-time) · [quality checks](#3-quality-checks) · [measuring](#4-measuring) ·
[decisions](#technical-decisions-worth-showing) · [what went wrong](#what-went-wrong-and-what-i-changed) · [code samples](#code-samples)

## The system in one picture

```mermaid
flowchart LR
  subgraph Write
    N["Newsroom<br/>feeds → draft → translations"]
    G["Guides by hand<br/>3+ sources compared"]
  end
  subgraph Check
    P["Phone approval page<br/>private network only"]
    Q["Source and language checks"]
  end
  subgraph Ship
    B["Astro build"] --> D{"Checks on the<br/>built HTML"}
    D -- errors --> X["Deploy stops"]
    D -- clean --> W["Cloudflare Worker<br/>+ static files"]
  end
  subgraph Learn
    I["IndexNow<br/>changed URLs"]
    S["Search Console API<br/>every morning"]
  end
  N --> P --> B
  G --> Q --> B
  W --> I
  W --> S --> G
```

The two ways of writing are two generations of the project. The newsroom came first and ran until 15 December.
Since then every page is written or improved one at a time.

## 1. The newsroom: feeds to phone, in five languages

A small automated newsroom, scheduled on my [home server](https://github.com/halisenturk/homelab):

```mermaid
flowchart LR
  F["RSS feeds"] --> C["Group items<br/>about one story"]
  C --> O{"At least two<br/>outlets?"}
  O -- no --> X["Skipped<br/>no API call"]
  O -- yes --> W["Write in English<br/>structured output"]
  W --> T["Adapt to four<br/>languages"]
  T --> K["Compare with<br/>the sources"]
  K --> H["Approval page<br/>on my phone"]
  H -- Publish --> Q["Queue<br/>one every 15 min"]
  H -- Correct --> E["Small edits,<br/>all languages"]
  E --> K
```

- **Grouping before paying.** Headlines about the same story are matched by shared keywords, in plain JavaScript. The stories to skip
  are known before the first API call. → [`cluster.mjs`](samples/newsroom/cluster.mjs)
- **Structured output.** The model answers in a fixed schema (title, slug, category, tags, key figures, body), checked by Zod.
  Code then applies its own rules: too thin, topic already covered, slug taken.
- **A fact-checking desk.** A second call compares each draft with the text of its sources and lists what an editor must look at.
  → [`precheck.mjs`](samples/newsroom/precheck.mjs)
- **Edits instead of rewrites.** "The date is the 12th, not the 21st" changes one sentence in five languages. The model returns
  find-and-replace edits, not five new articles. An edit that does not match exactly once is refused. → [`edits.mjs`](samples/newsroom/edits.mjs)
- **A person at the end.** Drafts wait on a small web page that opens only on my private network: publish, correct or delete with a
  tap. The decision to publish stays with a person.
- **A budget in code.** Stories per run and per day, a maximum number of waiting drafts, and the cost of every call in the log.
  When nobody reviews, the newsroom stops writing.

## 2. Publishing today: one page at a time

There is no automatic production any more. Each day one existing page is compared with **at least three sources**, corrected, and
completed with a table or an answer that readers do not find elsewhere.

```mermaid
flowchart LR
  subgraph Source
    MD["Markdown guides<br/>one file per language"]
    TS["Typed data<br/>codes, missions, facts"]
  end
  subgraph Build
    REL["Related guides<br/>TF-IDF similarity"]
    AST["Astro static build<br/>pages, sitemap, RSS, CSV/JSON"]
    OG["Share images<br/>Satori + resvg"]
    CHK{"dist-check<br/>0 issues?"}
  end
  subgraph Cloudflare
    W["Worker<br/>canonical URLs, 410s"]
    A["Static assets"]
  end
  MD --> REL --> AST
  MD --> AST
  TS --> AST
  AST --> OG --> CHK
  CHK -- no --> STOP["Deploy stops"]
  CHK -- yes --> A
  V["Visitor"] --> W --> A
  CHK -- yes, after deploy --> IN["IndexNow<br/>changed URLs only"]
```

- **Content:** a Markdown file per guide and language, with front matter checked by Zod. Translations share one slug, which gives the hreflang pairs.
- **Build:** related guides are computed, then Astro renders everything, including the data downloads and one 1200×630 share image per guide and language.
- **Release:** one command, and only one at a time: a second deploy waits for the first. Wrangler uploads the site, then IndexNow is told
  only about new or changed URLs. → [`ship.sh`](samples/pipeline/ship.sh)

## 3. Quality checks

| Check | When | How |
|---|---|---|
| Links, JSON-LD, titles, one `h1`, hreflang pairs | before every deploy, on the **built HTML** | [`dist-check.py`](samples/pipeline/dist-check.py), one error stops the deploy |
| Has a page disappeared by accident? | before every deploy | every address ever announced must still give a page, a redirect or a 410 |
| Does each cited source cover the topic? | while a page is being worked on | [`source-relevance.py`](samples/quality/source-relevance.py) |
| Too close to a source? | while a page is being worked on | longest identical run of words, and numbers that appear in no source |
| Two of our guides on the same topic? | from time to time | TF-IDF similarity between all pairs |
| Spanish and German spelling | after a text change | the hunspell dictionaries that ship with Firefox |
| Every page at phone and desktop width | after a change of layout | headless Chrome, two widths per page |
| Changed pages answer correctly | after the deploy | requests to the live addresses |

## 4. Measuring

- **Every morning:** clicks, impressions, sitemap errors and official search announcements, read through the Search Console API and
  summed up in a short report. → [`gsc.mjs`](samples/seo/gsc.mjs)
- **Once or twice a week:** the index status of the addresses, one by one, through the URL Inspection API.
- **On the site:** "most read" lists are computed from search demand at build time. If the API is down, the last list is kept, so a
  report can never break a build.

## Technical decisions worth showing

1. **One URL per page, decided in the Worker.** http, www, trailing slash, `.html` and `index.html` variants all get a single 301 to one address.
2. **410 instead of 404 for deleted pages.** Removed paths answer 410 Gone on every host with no redirect first, so crawlers see the removal at once.
3. **The deploy gate tests the output.** Checks run on the finished HTML, so template bugs are caught as well as content mistakes.
4. **Related guides without a service or a model.** TF-IDF and cosine similarity in plain JavaScript at build time.
5. **Agreement counts, not just answers.** The code database shows how many published lists give the same code, so readers can judge.
6. **Nothing to break into.** No database and no login page. Security headers force HTTPS, forbid framing and switch off camera,
   microphone and location.

## What went wrong, and what I changed

- **One site, four addresses.** With and without `www`, encrypted or not, the site answered everywhere, and search engines saw copies.
  → One redirect rule in the Worker. *Test all four forms on launch day.*
- **Off-topic sources.** Automatic grouping had mixed up neighbouring topics: 32 links in 27 guides did not cover their subject.
  → All removed, and a script now reads the sources of every page I work on. *An automatic source needs checking like everything else.*
- **Two automations, one file.** A manual correction kept disappearing: the approval service rewrote the article just after it.
  → A fixed order: nobody touches the text until preparation is finished. *Two writers on one file need a traffic rule.*

- **A retry without an end.** When a deploy failed, the approval page tried again every minute, forever, and said nothing.
  → Longer and longer pauses, then it stops, shows the reason and a "try now" button. *Every retry needs a last one.*
- **Two deploys at the same time** would have mixed two builds into one site. Found by reading the code, before it happened.
  → A lock around the whole release. *If two things can start it, two things will.*

## Code samples

| File | What it shows | Tested here |
|---|---|---|
| [`samples/newsroom/cluster.mjs`](samples/newsroom/cluster.mjs) | Grouping headlines into stories, minimum number of outlets | runs with a demo |
| [`samples/newsroom/edits.mjs`](samples/newsroom/edits.mjs) | Safe find-and-replace edits from a model | runs its own checks |
| [`samples/newsroom/precheck.mjs`](samples/newsroom/precheck.mjs) | Fact-checking call with a Zod schema | with a fake API client |
| [`samples/quality/source-relevance.py`](samples/quality/source-relevance.py) | Distinctive words of an article against its cited pages | yes |
| [`samples/seo/gsc.mjs`](samples/seo/gsc.mjs) | Search Console reports with a self-signed token, no dependency | yes, on the real site |
| [`samples/pipeline/dist-check.py`](samples/pipeline/dist-check.py) | The deploy gate on the built HTML | the original runs before every deploy |
| [`samples/pipeline/ship.sh`](samples/pipeline/ship.sh) | The release in 20 lines: lock, build, gate, deploy, announce; stops at the first failure | runs for every deploy, shown as is |
| [`samples/pipeline/related.mjs`](samples/pipeline/related.mjs) | Related guides: TF-IDF, cosine, small boosts | yes |
| [`samples/src/split-html.ts`](samples/src/split-html.ts) | Split HTML after the n-th **top-level** paragraph | yes |
| [`samples/worker/index.js`](samples/worker/index.js) | The Worker: one canonical URL, 410 Gone, `noindex` on preview hosts (`gone.json` holds invented paths) | six addresses, with a fake asset server |

The newsroom, quality and search samples are rewritten for readability from the production scripts.

## Tech stack

Astro 7, TypeScript, Zod, Cloudflare Workers with static assets, Wrangler, Satori, resvg, sharp, Node.js, Python 3 (standard library
only), Claude API, IndexNow, Google Search Console API. Fonts are self-hosted (Newsreader, Inter).

The videos of the same project have their own repository: [npcwire-studio](https://github.com/halisenturk/npcwire-studio).

## En français

Un site de guides en trois langues et tout le système qui l'entoure : une petite rédaction automatisée (flux, rédaction, traduction, vérification,
validation depuis le téléphone), utilisée jusqu'au 15 décembre, puis un travail page par page à partir d'au moins trois sources. Un contrôle du site
construit bloque la mise en ligne à la moindre erreur. Les exemples de code sont dans `samples/`.

## License

The code in `samples/` is MIT-licensed. The NPCWire name, the guide texts and all images are **not** covered by this license.

Unofficial fan site. Not affiliated with Rockstar Games or Take-Two Interactive.
