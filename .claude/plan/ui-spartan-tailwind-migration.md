# Plan: Migrate UI to spartan.ng + Tailwind CSS Design System

> Source PRD: [.claude/prd/ui-spartan-tailwind-migration.md](../.claude/prd/ui-spartan-tailwind-migration.md) — [GitHub Issue #5](https://github.com/kylebradshaw/beacon/issues/5)

## Architectural decisions

Durable decisions that apply across all phases:

- **Token system**: spartan/shadcn CSS custom property system (`--background`, `--primary`, `--accent`, etc.) with Beacon's dark palette as the `.dark` theme (default) and a complementary light theme. Custom `--highlight` token for facility gold/amber accent (`#ffd60a`).
- **Font stack**: `font-sans` → `"PT Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`. `font-serif` → `"Playfair Display", serif`. Configured via Tailwind `@theme` or CSS custom properties.
- **Breakpoints**: `sm` (430px — iPhone 15 Pro Max portrait), `md` (768px — tablets), `lg` (1024px — desktop). The 1024px responsive gate is removed entirely.
- **Mobile detail panels**: On viewports below `lg`, detail panels (tract, facility) render as bottom `hlm-sheet` instances instead of absolute-positioned overlay cards.
- **Mobile toolbar**: On viewports below `lg`, filters collapse behind a hamburger icon. Tapping opens an `hlm-sheet` drawer with filters stacked vertically. The wordmark, hamburger, and theme toggle remain visible in the collapsed bar.
- **Orientation banner**: On portrait orientation with `max-width: 932px`, show a dismissible "landscape recommended" banner. Dismissal persisted in localStorage.
- **SCSS approach**: Component SCSS files use `@apply` with Tailwind utilities, reference tokens via `var(--token)` — never hardcode hex colors. Animations and complex selectors stay in SCSS.
- **Theme toggle**: Adds/removes `dark` class on `document.documentElement`. Persists preference in localStorage. Coupled to Mapbox base style toggle (light/dark tiles).
- **Map z-index**: The map container always sits at the lowest z-index. All UI chrome (toolbar, panels, legend, sheets) layers above it.
- **spartan.ng scaffolding**: Use `npx nx g @spartan-ng/cli:hlm` to generate helm components: `hlm-button`, `hlm-input`, `hlm-card`, `hlm-select`, `hlm-popover`, `hlm-checkbox`, `hlm-slider`, `hlm-sheet`, `hlm-dialog`.

---

## Phase 1: Theme Token Foundation + Font Configuration

**User stories**: 1, 2, 3, 5

### What to build

Replace the default spartan oklch token values in `styles.scss` with Beacon's actual color palette. The dark theme (`#0f0f23` background, `#3a7ca5` primary, `#81c3d7` accent, `#ffd60a` highlight, `#e0e0e0` foreground) becomes the `:root.dark` block. Define a complementary light theme in `:root`. Add `--highlight` as a custom token for the facility gold/amber accent.

Wire PT Sans into Tailwind as `font-sans` and Playfair Display as `font-serif` so utility classes work. Remove the hand-rolled `.pt-sans-*` and `.playfair-display-*` helper classes from `styles.scss`, along with the manual `*, *::before, *::after` reset (Tailwind preflight handles this). Remove the `.hide` utility class (use Tailwind `hidden` instead).

Define responsive breakpoints: `sm` at 430px, `md` at 768px, `lg` at 1024px.

Set `dark` as the default class on `<html>` so the app looks the same after migration.

### Acceptance criteria

- [ ] `:root.dark` block contains Beacon dark palette mapped to all spartan token names
- [ ] `:root` block contains a complementary light theme
- [ ] `--highlight` custom token defined in both themes
- [ ] `font-sans` resolves to PT Sans stack, `font-serif` resolves to Playfair Display
- [ ] `.pt-sans-*`, `.playfair-display-*`, manual reset, and `.hide` removed from `styles.scss`
- [ ] `<html>` element has `class="dark"` by default
- [ ] Responsive breakpoints (`sm`, `md`, `lg`) configured
- [ ] App renders visually identical to current state (dark palette, same fonts)
- [ ] Existing tests pass

---

## Phase 2: Login Page (spartan.ng components)

**User stories**: 6, 7

### What to build

Migrate the login page from inline styles with hardcoded hex values to spartan.ng helm components and theme tokens. The centered card becomes `hlm-card`, the text input becomes `hlm-input`, and the submit button becomes `hlm-button`. All colors reference theme tokens.

The login layout is already a centered card — ensure it scales cleanly from 430px portrait up to desktop widths. The card should have a max-width and horizontal padding that prevents edge-to-edge stretching on mobile.

This is the first component to use helm primitives, so it validates the token system and component scaffolding end-to-end.

### Acceptance criteria

- [ ] Login uses `hlm-card`, `hlm-input`, `hlm-button` components
- [ ] All colors in login reference theme tokens — no hardcoded hex values
- [ ] Login renders correctly at 430px, 768px, and 1024px+ widths
- [ ] Form submission still calls `AuthService.login()` with the input value
- [ ] Error state still displays with destructive token color
- [ ] Loading/disabled states preserved
- [ ] Existing login tests pass

---

## Phase 3: Orientation Banner + Remove Responsive Gate + Theme Toggle

**User stories**: 4, 18, 21

### What to build

Remove the 1024px responsive gate (`isTooNarrow` signal, `MIN_WIDTH` constant, and the gate template/styles in `app`). The app now renders at all viewport widths.

Add a dismissible "landscape recommended" banner that appears on portrait orientation when the viewport is 932px or narrower (phone-sized). Dismissal is persisted in localStorage so it doesn't reappear on the same device. The banner uses theme tokens and Tailwind utilities — no custom SCSS.

Surface the currently hidden style toggle button as a visible `hlm-button` in the toolbar. Wire it to toggle the `dark` class on `document.documentElement`, persist the preference in localStorage, and continue to trigger `MapCoreService.toggleStyle()` for Mapbox tile switching.

### Acceptance criteria

- [ ] The 1024px responsive gate is completely removed
- [ ] App renders toolbar + map at all viewport widths down to 430px
- [ ] Portrait orientation on screens <=932px wide shows a dismissible "landscape recommended" banner
- [ ] Dismissing the banner persists in localStorage — doesn't reappear
- [ ] Theme toggle button is visible in the toolbar (no longer hidden)
- [ ] Clicking toggle adds/removes `dark` class on `<html>`
- [ ] Theme preference persists in localStorage across page reloads
- [ ] Mapbox tiles switch between dark-v11 and light-v11 with the toggle
- [ ] Both light and dark themes render correctly
- [ ] Existing tests pass

---

## Phase 4: Toolbar — Desktop Layout + Mobile Drawer

**User stories**: 8, 9, 10, 11

### What to build

Replace all native toolbar controls with spartan.ng helm components:
- Four `<select>` elements (Age, Language, Income, Radius) → `hlm-select`
- Race/Ethnicity multi-select → `hlm-popover` + `hlm-checkbox` (replaces the hand-rolled dropdown with `raceOpen` state and `@HostListener`)
- Opacity range input → `hlm-slider` (or Tailwind-styled range fallback if slider isn't available)

Convert all toolbar SCSS from hardcoded hex values to theme tokens.

**Desktop (>=lg)**: Horizontal bar layout as today, with helm components replacing native elements.

**Mobile (<lg)**: The toolbar collapses. Only the wordmark, a hamburger menu icon, and the theme toggle remain visible in the top bar. Tapping the hamburger opens an `hlm-sheet` (side or bottom drawer) containing all filter controls stacked vertically with clear labels. The sheet closes on backdrop tap or an explicit close button.

Filter changes still propagate through `FilterService` identically regardless of layout.

### Acceptance criteria

- [ ] All four selects use `hlm-select` and propagate values through `FilterService`
- [ ] Race/Ethnicity uses `hlm-popover` + `hlm-checkbox` — hand-rolled dropdown code removed
- [ ] Opacity uses `hlm-slider` or Tailwind-styled range
- [ ] All toolbar SCSS uses theme tokens — no hardcoded hex values
- [ ] Desktop (>=lg): horizontal toolbar layout with all controls visible
- [ ] Mobile (<lg): hamburger icon opens `hlm-sheet` with stacked filters
- [ ] Wordmark, hamburger, and theme toggle visible in collapsed mobile toolbar
- [ ] Sheet closes on backdrop tap and explicit close button
- [ ] Filter changes propagate correctly in both layouts
- [ ] Existing toolbar and filter tests pass

---

## Phase 5: Map Overlay Card Pattern + Legend

**User stories**: 12, 15

### What to build

Create a reusable map overlay card pattern built on `hlm-card` + Tailwind. The pattern provides:
- Semi-transparent background using `--card` token with alpha channel
- `backdrop-filter: blur(8px)`
- Themed border using `--border` token
- Drop shadow
- On desktop: absolute positioning within the map host at a configurable corner
- On mobile: the pattern adapts — the legend becomes a compact, repositioned element that doesn't obscure the map (e.g., smaller width, bottom-left pinned)

Migrate the legend to use this overlay card pattern. All legend SCSS converts to theme tokens and Tailwind utilities. The gradient bar, ticks, title, and subtitle retain their current layout.

### Acceptance criteria

- [ ] Reusable overlay card pattern exists (CSS class or wrapper component)
- [ ] Pattern provides semi-transparent background, backdrop blur, themed border, shadow
- [ ] Legend uses the overlay card pattern
- [ ] All legend SCSS uses theme tokens — no hardcoded hex values
- [ ] Legend renders correctly on desktop (bottom-left, absolute positioned)
- [ ] Legend renders appropriately on mobile (doesn't obscure map controls)
- [ ] Legend respects light and dark themes

---

## Phase 6: Tract Detail Panel

**User stories**: 13, 16, 17

### What to build

Migrate the tract detail panel to the map overlay card pattern and theme tokens.

**Desktop (>=lg)**: Right-side absolute-positioned overlay card, same layout as today. Bar chart rows (age distribution, top languages) use Tailwind utility classes for layout and spacing. Metric cards (median income, area, density) use Tailwind utilities and theme tokens.

**Mobile (<lg)**: The panel renders as a bottom `hlm-sheet` containing the same content. The sheet is scrollable and can be dismissed. Bar charts and metric cards reflow to fit the narrower width — metrics may stack vertically instead of in a horizontal row.

All colors, backgrounds, borders, and text reference theme tokens.

### Acceptance criteria

- [ ] Tract detail uses the map overlay card pattern
- [ ] All SCSS uses theme tokens — no hardcoded hex values
- [ ] Bar chart rows use Tailwind utilities for layout
- [ ] Metric cards use Tailwind utilities and theme tokens
- [ ] Desktop (>=lg): right-side overlay card, current layout preserved
- [ ] Mobile (<lg): bottom `hlm-sheet`, scrollable, dismissible
- [ ] Metrics reflow at narrow widths
- [ ] Panel respects light and dark themes
- [ ] Existing tract detail tests pass

---

## Phase 7: Facility Detail Panel

**User stories**: 14, 17, 22

### What to build

Migrate the facility detail panel to the map overlay card pattern. The gold/amber highlight border and background accent use the `--highlight` theme token instead of hardcoded `rgba(255, 214, 10, ...)` values.

**Desktop (>=lg)**: Bottom-right overlay card with highlight border, same layout as today. Pop-in animation preserved in component SCSS.

**Mobile (<lg)**: Bottom `hlm-sheet` with highlight accent styling. Pop-in animation adapted for the sheet entrance (or replaced with the sheet's own enter animation if it feels equivalent). Metric cards and radius rows reflow to fit narrow widths.

### Acceptance criteria

- [ ] Facility detail uses the map overlay card pattern
- [ ] Gold/amber accent uses `--highlight` token — no hardcoded hex values
- [ ] Pop-in animation preserved on desktop
- [ ] Mobile (<lg): bottom `hlm-sheet` with highlight styling
- [ ] Metrics and radius rows reflow at narrow widths
- [ ] All SCSS uses theme tokens
- [ ] Panel respects light and dark themes
- [ ] Existing facility detail tests pass

---

## Phase 8: Sheet/Dialog Scaffolding + Final Audit

**User stories**: 19, 20

### What to build

Ensure `hlm-sheet` and `hlm-dialog` patterns are scaffolded and available for future "page" overlays that render above the map. These components may already be generated from earlier phases (toolbar drawer, mobile detail sheets) — this phase confirms they're properly exported and documented as reusable patterns.

Perform a final audit of every component SCSS file to confirm:
- No hardcoded color values remain — everything uses `var(--token)` or Tailwind utilities
- All interactive controls use spartan.ng helm primitives
- All components render correctly across the three breakpoints (430px, 768px, 1024px+)
- Light and dark themes work consistently across all components
- The orientation banner, theme toggle persistence, and filter propagation all work end-to-end

### Acceptance criteria

- [ ] `hlm-sheet` and `hlm-dialog` are generated and available for use
- [ ] No hardcoded hex colors in any component SCSS file
- [ ] All components render correctly at 430px, 768px, and 1024px+
- [ ] Light and dark themes work across all components
- [ ] Orientation banner appears and dismisses correctly on portrait phones
- [ ] Theme toggle persists and switches all themed elements + map tiles
- [ ] All existing tests pass
