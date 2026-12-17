# UI Slop Checklist

Run before declaring any UI work done. Mark each item: ✅ pass · ❌ fix · ➖ n/a (justify).

## A. Art direction

- [ ] A design brief exists (purpose, primary action, audience/device, content inventory).
- [ ] One **named spatial/narrative idea** specific to this product (not "modern and clean").
- [ ] Palette: one neutral ramp + one accent. Accent used for the primary action or the focal
      content — not decoration.
- [ ] Type: 3–4 step scale with clear roles. No five near-identical sizes. Font choice justified
      by subject; deliberate weights.
- [ ] Spacing follows a 4/8-pt grid; radii and borders use shared tokens.
- [ ] Density chosen on purpose (compact vs. airy) and consistent within the screen.
- [ ] Not more than one "special effect" (glass, glow, gradient, shader, 3D) per screen, and it
      has a content reason.

## B. Layout & structure

- [ ] Not the default: centered hero + gradient blob + 3 identical icon cards + logo cloud.
- [ ] Each section/viewport has **one job and one dominant element**.
- [ ] Asymmetry, negative space, or an unusual grid is used intentionally somewhere.
- [ ] Real content (real titles/numbers/images) or clearly realistic placeholders — no lorem,
      no "Feature One / Feature Two", no empty gradient boxes.
- [ ] Empty, loading, error, and permission states designed for every screen.

## C. Mobile & flow

- [ ] Built mobile-first; checked at 390×844 (and 1440×900 desktop).
- [ ] Bottom nav ≤ 5 labeled items; thumb-reachable; safe-area insets respected.
- [ ] Thumb zone respected for primary actions; tap targets ≥ 44×44 px.
- [ ] Flows designed end-to-end (entry → value → action → result → paywall/error), not just
      the happy-path screen.
- [ ] Footer: one typographic anchor + 2–3 tight link groups on mobile (no 6-column walls).
- [ ] Paywalls/upsells: price, terms, restore, and close all visible in one glance.

## D. Motion

- [ ] State changes 120–200 ms; sheets/drawers 240–360 ms; press feedback ≤ 100 ms.
- [ ] Only `transform`/`opacity` animated for UI motion.
- [ ] Springs/overshoot only for reward or physical controls.
- [ ] No infinite decorative loops (pulsing glow, floating icons, sparkles, gradient shift).
- [ ] No reveal-on-scroll for every section.
- [ ] Motion explains cause → effect; nothing animates without an origin/destination.
- [ ] `prefers-reduced-motion: reduce` disables non-essential motion.
- [ ] No autoplay audio; autoplay video is opt-in.

## E. Interaction & accessibility

- [ ] Every interactive element has visible `:focus-visible` styling.
- [ ] Keyboard paths exist for all interactions (including custom drag/hold gestures).
- [ ] One `<main>`, one `<h1>`, sensible heading order, labeled inputs, `aria-live` for async.
- [ ] Contrast ≥ 4.5:1 for body text, ≥ 3:1 for large text and UI boundaries.
- [ ] State communicated by more than color (icon/label/text).
- [ ] No modal for non-destructive secondary actions; no hidden close buttons; no fake countdowns.

## F. Copy

- [ ] Headlines are concrete and declarative.
- [ ] No "supercharge / seamlessly / unlock / elevate / revolutionize / empower / unleash".
- [ ] Numbers and specifics where possible; no emoji used as the sole icon for primary actions.

## G. Verification

- [ ] Typecheck, lint, and build pass.
- [ ] Visual check at phone and desktop widths with real data.
- [ ] **Subtraction pass**: removed one decorative element and one animation; the screen didn't
      get worse.
- [ ] "Would a stranger say this looks like a template?" — if yes, go back to §A.

## Quick slop score (optional)

Count ❌ items: **0–2** ship · **3–5** iterate before review · **6+** redesign, don't patch.
