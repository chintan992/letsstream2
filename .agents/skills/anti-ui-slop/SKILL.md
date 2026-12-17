---
name: anti-ui-slop
description: Use for ANY user-facing UI work (new screens, pages, components, redesigns, landing pages, mobile/PWA flows) before writing markup, and again before declaring the work done. Forces a content-derived, art-directed design instead of generic AI-default layouts, and audits the result against a concrete "UI slop" checklist. Applies to any coding agent (Claude Code, Codex, Cursor, Copilot, Gemini, opencode, Kilo, etc.).
version: 1.0.0
---

# Anti UI Slop

Generic "AI slop" UI means the model reaches for its most common training-distribution
pattern instead of designing for the content: centered hero + gradient blob + three identical
feature cards, glassmorphism everywhere, purple-to-blue gradients, five different font sizes,
everything fading up on scroll. This skill replaces those defaults with a **design brief →
art direction → build → slop audit → reference pass** loop.

The references in [`references/`](./references/REFERENCES.md) show what _non-generic_ looks
like. Use them to **transfer principles, never to copy assets, code, or brand-specific layouts.**

## When this applies

Trigger on: creating or editing pages, screens, layouts, navigation, cards, lists, modals,
forms, empty/loading/error states, footers, onboarding, PWA install prompts, or any styling.
Skip for: pure backend logic, tests, config, or docs with no UI.

## The loop (do not skip steps)

### 1. Write a design brief first (≤10 lines)

Before any JSX/CSS, state in chat (or in the PR description):

- **What the screen is for** and the single most important action on it.
- **Audience + context**: device (phone-first?), light/dark, thumbs vs mouse, network quality.
- **Content inventory**: what real data/text/images exist on this screen (real titles, counts,
  artwork, timestamps). If content is unknown, list what you will use as realistic placeholder.
- **One spatial/narrative idea** that makes this screen specific to _this_ product.
- **Type + color + spacing decisions** (see step 2).
- **One signature motion** (optional, max one per screen).

If you cannot name a specific idea, you are about to produce slop. Go to step 2.

### 2. Derive the design from the content, not from defaults

- **Palette**: one neutral ramp (e.g. 4–6 steps such as `#171717 → #919191 → #F3F3F3`) + one
  accent used sparingly. Accent = the thing users should do or look at. Do not use color to
  decorate.
- **Type**: a deliberate 3–4 step scale with clear roles (display / title / body / caption).
  Pick a system/display pairing that fits the subject. Avoid five near-identical sizes, and
  avoid `font-family: Inter` + all-default weights as an unexamined reflex.
- **Spacing**: a 4/8-pt grid. Reuse spacing tokens; don't invent one-off values.
- **Density**: choose deliberately. Editable dashboards/observability = compact, hairline
  dividers, small tabular numerals. Marketing/editorial = generous negative space, one idea per
  viewport. Don't mix both without a reason.
- **Surfaces**: radius, borders, and elevation are tokens applied consistently. Do not blanket
  every container in `rounded-xl border border-white/10 bg-white/5 backdrop-blur`.
- **Status color is semantic**: success/warning/error/running are encoded redundantly (color +
  icon + text). Never color-only state.

### 3. Build mobile-first, flow-first

- **Design flows, not isolated screens**: entry → value → action → result → empty/permission/
  paywall/error. A screen without its empty, loading, and error states is not done.
- **Mobile nav**: ≤5 labeled items, thumb-reachable, respects `env(safe-area-inset-*)`.
- **Mobile footer**: one typographic anchor (large wordmark or statement) + 2–3 tight link
  groups, collapsed (not six columns of 11px text).
- **Touch feedback in <100 ms**: press scale (~0.97) or opacity tint on interactive elements,
  then load. Skeletons that match the final layout beat spinners.
- **Preserve spatial continuity**: card expands into the detail page, sheet replaces keyboard,
  tab indicator slides to the tapped tab. Interruptible and reversible.
- **Accessibility is part of "non-slop"**: focus-visible rings, keyboard paths for every
  interaction, real `<h1>`, `<main>`, labels on inputs, `aria-live` for async status, contrast
  ≥ 4.5:1 body text, and `@media (prefers-reduced-motion: reduce)` disabling non-essential motion.

### 4. Motion: cause-and-effect, not decoration

| Kind                                    | Duration                      | Easing                                                 |
| --------------------------------------- | ----------------------------- | ------------------------------------------------------ |
| Hover/press/toggle state                | 120–200 ms                    | ease-out (or spring for physical controls)             |
| Popover, dropdown, tooltip              | 150–220 ms                    | ease-out, origin-aware (`transform-origin` at trigger) |
| Bottom sheet / drawer / page transition | 240–360 ms                    | spring or cubic-bezier ease-out                        |
| List stagger                            | 3–6 items max, 20–40 ms apart | ease-out                                               |
| Continuous/decorative loops             | **avoid**                     | —                                                      |

- Animate `transform` and `opacity`; never animate `height`/`top`/`width` for layout motion.
- Spring/overshoot only for reward or physical objects (toggle, FAB confirm, pull-to-refresh).
  Utility motion uses plain ease-out.
- Animations must communicate cause → effect (a card resolves into a row, a checkmark draws,
  a number rolls). Reveal-on-scroll for every section is banned.
- Never autoplay sound. Never animate loops that can't be stopped (pulsing "glow", floating
  play icons, infinite sparkle). Honor reduced motion.

### 5. Run the slop audit (before saying "done")

Read [`references/SLOP_CHECKLIST.md`](./references/SLOP_CHECKLIST.md) and go through it
line by line. For each hit, either fix it or write one sentence explaining why the specific
choice is justified by the brief. Also run the **subtraction pass**: remove one decorative
element and one animation from the screen; if it didn't get worse, leave them removed.

### 6. Do the reference pass (when the design feels generic)

1. Open [`references/REFERENCES.md`](./references/REFERENCES.md) and pick the site whose
   swimlane matches the task (mobile motion, components, SaaS/marketing, footer, app flows).
2. `web_fetch` its relevant listing/collection pages and extract **patterns**, not pixels:
   structure of sections, type scale, palette ramp, spacing rhythm, motion timing, nav/footer
   composition.
3. Write 3–5 bullets of what you're borrowing conceptually, then implement in this project's
   own tokens. Do not paste their components, fonts, or copy.
4. If the reference content can't be fetched (paywall/JS-only/429), say so and rely on the
   principles already distilled in `REFERENCES.md`. Never fabricate "I saw X on Y".

## Hard bans (unless the brief explicitly requires it)

- Centered hero + gradient blob/mesh + three identical icon feature cards + logo cloud.
- Purple→blue→pink gradients as the primary brand surface; "AI sparkle" icons.
- Glassmorphism on every card, nav, and modal.
- Stock-phrase copy: "supercharge", "seamlessly", "unlock your potential", "elevate",
  "revolutionize". Write concrete, declarative headlines and specific numbers.
- Emoji as the only icon system for primary actions; `hello-world`/lorem content left in.
- Placeholder gradients/boxes instead of real imagery or real UI screenshots.
- Uniform 200 ms ease applied to everything; hover-lift on every card.
- Modal dialogs for non-destructive secondary actions; hidden close buttons; fake countdowns.
- Decorative "data" KPI card grids when a real chart, table, or flow would explain better.

## Output contract

When presenting UI work, include:

1. The design brief (≤10 lines).
2. A short "why this isn't slop" paragraph naming the art-direction choices (type, palette,
   density, the one idea) and the signature motion, if any.
3. Slop-audit result: `pass` or list of accepted trade-offs with justifications.
4. Verification: typecheck/lint/build and a visual check at 390×844 (mobile) and 1440×900.

## Definition of done

- Brief written, art direction derived from content, mobile + empty/loading/error states built.
- Slop checklist reviewed; no unexplained hits; subtraction pass done.
- Reduced motion, keyboard, focus, safe areas verified.
- Typecheck, lint, build pass; screenshots checked at phone and desktop widths.
