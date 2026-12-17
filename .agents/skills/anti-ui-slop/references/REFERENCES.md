# Reference Library — anti UI slop

Curated by the project owner as the "good taste" corpus for mobile apps and web products.
Each entry records what the site is, **which patterns to transfer**, and **access limits**
so an agent never claims to have seen something behind a paywall.

> Rules for using this file
>
> 1. Fetch live pages for specifics (`web_fetch https://…`), then distil patterns.
> 2. Extract structure, rhythm, and principles — never copy components, fonts, imagery, or copy.
> 3. If a site is gated/JS-only/429, say so and use the distilled principles below.
> 4. Prefer the site whose lane matches the task (table at the bottom).

---

## 1. HorizonX — https://horizonx.so

**Lane:** art direction, cinematic UI kits, textures/shaders, coded templates.
**Status:** public product pages; source code paywalled ($24.99/mo). Stills only.

**Observed work:** Sakura Ronin Cinematic Hero, Maison Arc Gallery, Lotus Perfume,
Meridian Runway, Alder & Stone.

**Patterns worth transferring**

- Each piece is **one art-directed scene**, not a "section pack". The scroll _is_ the layout
  (petal-fall prologue, 3D museum walk, fragrance chapters, runway push-in).
- Type and palette are **derived from the subject** (rose mist, walnut/leather, slate), with
  sparse editorial type, mono technical labels, seal/stamp title cards.
- Surfaces are **physical**: fogged glass, frost, spotlight, bloom — used as one moment, not
  a global style.
- Motion is content-bound and physical: ink-draw, ripples, mist, zoom, opt-in audio;
  reduced-motion and no-WebGL fallbacks designed up front.
- Mobile docks a compact product card at the bottom instead of re-flowing the whole scene.

**Anti-slop lesson:** one spatial idea per screen, choreographed intro → rest. Not a centered
SaaS hero with mesh blobs and floating glass cards.

---

## 2. Inspora — https://inspora.design

**Lane:** cross-discipline visual inspiration (web, branding, product, motion, illustration, 3D, print).
**Status:** client-rendered; some pages 429/checkpoint or need a reader proxy. Copy is sparse;
media is the content. Hover behaviour could not be verified.

**Observed work:** Component Anatomy; micrographics/artifacts; a dense AI-agent dashboard with a
color-coded run timeline; "Lift to pay" tactile payment gesture.

**Patterns worth transferring**

- **Curate hard, frame neutrally**: the gallery chrome disappears; the work supplies the color.
- **One strong artifact per tile**, mixed aspect ratios — never identical card shells.
- Show **motion in situ** (clips), not as a separate category.
- Credit the maker; keep labels small and quiet.

**Anti-slop lesson:** a product should have one signature artifact/visual motif that recurs —
not a grid of interchangeable "cards".

---

## 3. affectUI — https://affectui.com

**Lane:** React components for AI products & dashboards (297 components/screens/blocks; shadcn CLI/MCP).
**Status:** docs public; most previews/source are Pro. Rendered visuals not judged; behavior described in docs.

**Observed work:** Agent Activity Log, Agent Metro Map, Token Flow, Apricot Gradient, approval
countdown, undo, inline replies.

**Patterns worth transferring**

- **Observability as interface**: lanes, swimlanes, trees, metro maps, waterfalls, Sankey —
  choose the diagram that matches the data shape (tree = hierarchy, swimlane = handoff,
  waterfall = time/cost).
- Calm but dense: fine rails, hairline dividers, small labels, tabular numbers.
- **Motion explains state**: pulses travel along active links, checkmarks draw, numbers roll,
  resolved cards morph into compact rows.
- Status is **redundantly encoded** (color + icon + label): running / needs-you / failed.
- Reveal depth on demand; one accent only.

**Anti-slop lesson:** replace KPI-card grids and "AI sparkles" with a diagram that actually
shows what the system is doing.

---

## 4. Bencho — https://bencho.dev

**Lane:** interactive UI micro-interactions & blocks (196 live blocks, tunable and copyable).
**Status:** block pages public; sampled blocks were Pro. Behaviour described, visuals not judged.

**Observed work:** File Wheel, Vinyl Player, Jelly Tabs, Hold to Delete.

**Patterns worth transferring**

- **Physical metaphors**: a vinyl record drops and spins with weight and can be drag-scrubbed;
  a file wheel opens at the finger; a jelly pill stretches 0–100.
- **Direct manipulation**: the UI follows the finger, is interruptible, and reverses when released.
- **Hold-to-delete** fills a ring, the bin shakes near the end, early release drains — destructive
  actions get a physical gesture instead of a modal.
- Stiff springs and weight over uniform easing; **one tunable signature parameter** per block.
- Every micro-interaction has keyboard equivalents.

**Anti-slop lesson:** ban the "200 ms ease on everything" and hover-lift-everywhere defaults.

---

## 5. 60fps — https://60fps.design

**Lane:** mobile UI animations from the best iOS apps, filterable by gesture/pattern/effect/element.
**Status:** descriptions and metadata readable; videos are the product (timings described, not measured).

**Observed work:** Airbnb "Tactile Tab Button Interaction", Linear "Issue Actions Popup
Interaction", Duolingo "XP Gained Fab Pop Animation", CRED tab animations.

**Patterns worth transferring**

- **Acknowledge touch in <100 ms** (scale/opacity), then load.
- **Spatial continuity**: sheet replaces keyboard; card expands into page; no layout jump.
- Spring/overshoot only for reward or playful moments; utility motion is short ease-out.
- Stagger 3–6 items at ~20–40 ms; never cascade the whole page.
- Animate transform/opacity only.
- Loading/empty states are designed as part of the interaction (content cuts to skeletons, then
  cards slide/fade in).

**Anti-slop lesson:** spinners where skeletons fit; 500 ms "smooth" transitions; bouncing that
has no origin or destination.

**Timing cheatsheet:** state change 120–200 ms ease-out · sheet/drawer 240–360 ms spring ·
press feedback ≤ 100 ms · stagger 20–40 ms.

---

## 6. BoardUI — https://boardui.com

**Lane:** React + Tailwind design system for dashboards and agentic products.
**Status:** docs and many previews public; Pro templates gated; RTL/mobile only partly visible.

**Observed work:** Stat Cards (three densities), Activity Rings, Home Dashboard, AI Chat.

**Patterns worth transferring**

- **Tokens before components**: one composite type scale (e.g. 14 px body, 12/11 px captions,
  ~64 px display) in a few weights; consistent radii and hairlines.
- Neutral surfaces with restrained tinted icon tiles; semantic colors for deltas and dark mode.
- **Consistent chart grammar** (current period solid, prior period dashed).
- Floating/sliding sidebar; sliding pill indicator; spring switch; blur skeleton; streaming steps.
- Test RTL and dark mode, not just LTR light.

**Anti-slop lesson:** the default shadcn look (rainbow chart colors, "AI" glow, inconsistent
radii, giant type in a dense UI) is slop if nothing has been decided locally.

---

## 7. Land-book — https://land-book.com

**Lane:** curated website design gallery (websites, sections, mobile, motion, headlines, by style/stack).
**Status:** listings and metadata public; full screenshots/Pro gated.

**Observed work:** PICO (speaker), Notion, Coframe, Spade, Plasma.

**Patterns worth transferring**

- **Editorial sequencing**: claim → product image → proof → invitation; each section has one
  job and one dominant element.
- Deliberate ramp: black-and-white/near-grey palette with exact greys (#171717, #323232,
  #525252, #757575, #919191, #F3F3F3), one typeface family, parallax only where it adds depth.
- Declarative, short, human headlines ("Music belongs here.") over feature-list sludge.
- Intentional asymmetry and negative space.

**Anti-slop lesson:** centered hero + gradient blob + three identical feature cards + logo
cloud + "supercharge your workflow" copy is the canonical slop signature.

---

## 8. Saaspo — https://saaspo.com

**Lane:** best SaaS website designs, filterable by page type, section, interactive style, stack.
**Status:** at the time of capture, blocked by HTTP 429 / Vercel Security Checkpoint. Names seen
via search snippets only (Seamless, Gumloop, Owner, Playground, Primefold, Central) — layouts
**unverified**.

**Principles (structural, reliable regardless of visuals)**

- Steal **structure, not surfaces**: map the page-type anatomy (hero → proof → features →
  pricing → FAQ → footer) before styling.
- Build sections as **composable, independently useful modules**.
- **One interactive moment per page**, and it must explain the product (real product UI, not
  abstract 3D).
- Pricing and primary CTA must be unambiguous.

**Anti-slop lesson:** template sameness — same hero rhythm, same tilted dashboard mockup, same
gradient CTA on every SaaS.

---

## 9. footer.design — https://footer.design

**Lane:** footer-only inspiration, tagged by style (Typographic, Large Type, Bold, Minimal,
Brutalist, Grid, Cartoon, Monochromatic, Dark, Bright…). **Status:** tags and desktop/mobile
crops readable; content is image-based.

**Observed work:** Scootch, TerraFirma, Baseten, Lucky Air Balloon, Tactile UI, Nothin', Simile,
Heron AI.

**Patterns worth transferring**

- Every footer has **one strong typographic anchor** (oversized wordmark or statement) plus
  tight link groups.
- Footers get a **separate mobile composition** (2–3 columns or accordion), never a squeezed
  desktop grid of 11 px text.
- Real navigation + legal + one clear next action; a brand-matched surface (dark field, tinted
  neutral, or a bold color) instead of default grey.

**Anti-slop lesson:** six-column link walls on mobile, or "© 2026 Company. All rights reserved."
as the entire idea.

---

## 10. Appllama — https://appllama.io

**Lane:** app design ideas — ~123k iOS screens and flows indexed by screen type and flow.
**Status:** screens blurred behind signup; categories, counts, flow steps, and revenue labels visible.

**Taxonomy as evidence of the mobile canon:** Onboarding (~34k), Welcome (~8.6k), Settings (~6.3k),
Home/dashboard (~5.8k), Paywall (~4.5k). Paywall sub-patterns: subscription paywall,
limited-time discount paywall, coin purchase paywall.

**Observed apps:** Windy.com, Too Good To Go, RIZZ, Webull, Lightleap, AURA, Flickr.

**Patterns worth transferring**

- **Design flows screen-by-screen in real order**: welcome → value props → permission → paywall.
- Paywall = one glanceable card: price, trial terms, restore link, obvious close.
- One strong product image per onboarding step (not three stacked phone mockups).
- Bottom navigation ≤ 5 labeled items; real screenshots over abstract illustrations.

**Anti-slop lesson:** dark-pattern paywalls, fake countdowns, hidden close, generic
"unlock your potential" onboarding, screen after screen of identical cards.

---

## Cross-site rules (the distilled core)

1. Start from content hierarchy and **one dominant idea per viewport**; style second.
2. One neutral ramp + **one accent**; 4/8-pt spacing; a 3–4 step type scale.
3. Motion: 120–200 ms state changes, 240–360 ms sheets; spring only for reward; honor
   `prefers-reduced-motion`.
4. Prefer **real UI, real copy, specific numbers** over abstract gradients and stock phrases.
5. Design **mobile nav and footer first-class**: large anchor, few links, safe-area padding.
6. Before shipping, **remove one decorative element and one animation**; keep them removed.

## Which site for which task

| Task                                               | Start with                  |
| -------------------------------------------------- | --------------------------- |
| Landing / marketing page                           | Land-book, Saaspo, HorizonX |
| Footer or site navigation                          | footer.design, Land-book    |
| Dashboard / data-dense product                     | BoardUI, affectUI           |
| An interactive component or gesture                | Bencho, 60fps               |
| Mobile app screen or onboarding/paywall flow       | Appllama, 60fps             |
| A signature visual motif or art direction          | Inspora, HorizonX           |
| Overall "does this look like everyone else?" check | Land-book, Inspora, Saaspo  |
