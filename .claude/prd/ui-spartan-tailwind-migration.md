# Migrate UI to spartan.ng + Tailwind CSS Design System

**GitHub Issue:** [#5](https://github.com/kylebradshaw/beacon/issues/5)

## Problem Statement

Beacon's UI is built entirely with hand-rolled SCSS — hardcoded hex colors, manual layout, custom form controls, and bespoke card styles duplicated across components. There is no shared design system, no token-based theming, and no component library. This makes the UI brittle to change: adding a new panel means re-inventing card styles, every dropdown is custom, and switching between light/dark themes is impossible without touching every file.

spartan.ng (helm components + brain primitives) and Tailwind CSS have been added to the project but are not yet used. The existing UI needs to be migrated onto this foundation so that all current and future UI work flows through a single, consistent design pipeline.

## Solution

Migrate all Beacon UI components from hand-rolled SCSS to spartan.ng helm components styled via Tailwind CSS, with the existing color palette mapped into the shadcn/spartan CSS variable token system. Establish a reusable "map overlay" pattern for panels that float above the map. Support both light and dark themes (defaulting to dark) and surface the existing hidden style toggle. After migration, all component styling should use SCSS files that leverage Tailwind (`@apply`, theme tokens) rather than raw hex values, and all interactive controls should use spartan.ng helm primitives.

## User Stories

1. As a developer, I want all colors defined as CSS custom property tokens (`--background`, `--primary`, `--accent`, etc.) so that I never hardcode hex values in component styles.
2. As a developer, I want a dark theme configured as the default in the token system, with the current palette mapped in (`#0f0f23` → `--background`, `#3a7ca5` → `--primary`, `#81c3d7` → `--accent`, `#ffd60a` → highlight/warning), so the app looks the same after migration.
3. As a developer, I want a light theme defined alongside the dark theme so the app can switch between them.
4. As a user, I want a visible theme toggle in the toolbar so I can switch between light and dark modes.
5. As a developer, I want PT Sans wired into Tailwind as `font-sans` and Playfair Display as `font-serif` so I can use `font-sans` / `font-serif` utility classes instead of raw font-family declarations.
6. As a developer, I want the global `styles.scss` cleaned up — remove the hand-rolled reset, font-face helper classes, and `.hide` utility, replacing them with Tailwind equivalents and theme tokens.
7. As a user, I want the login page to use spartan.ng `hlm-card`, `hlm-input`, and `hlm-button` components so it matches the design system.
8. As a user, I want the toolbar to use `hlm-select` for the Age, Language, Income, and Radius filter dropdowns instead of native `<select>` elements.
9. As a user, I want the Race/Ethnicity multi-select to use `hlm-popover` + `hlm-checkbox` instead of the hand-rolled dropdown.
10. As a user, I want the opacity control to use `hlm-slider` instead of a native range input.
11. As a user, I want the toolbar to use theme tokens for all colors (background, borders, text) so it respects the active theme.
12. As a developer, I want a reusable "map overlay card" component or style pattern (built on `hlm-card` + Tailwind) that provides the semi-transparent background, backdrop blur, border, and shadow used by panels floating over the map.
13. As a user, I want the tract detail panel to use the map overlay card pattern and theme tokens, preserving the same layout and information density.
14. As a user, I want the facility detail panel to use the map overlay card pattern with its gold/amber highlight accent mapped to a theme token, preserving the pop-in animation.
15. As a user, I want the legend to use the map overlay card pattern and theme tokens.
16. As a user, I want the bar chart rows in tract detail (age distribution, top languages) implemented with Tailwind utility classes instead of custom SCSS, since no spartan.ng chart component exists.
17. As a user, I want the metric cards (median income, area, density in tract detail; capacity and 65+ pop in facility detail) styled with Tailwind utilities and theme tokens.
18. As a user, I want the responsive gate ("please open on a larger screen") styled with Tailwind utilities and theme tokens, no custom SCSS.
19. As a developer, I want `hlm-sheet` or `hlm-dialog` patterns available for future "page" overlays that render above the map (the map always stays at the lowest z-index).
20. As a developer, I want every component's SCSS file to use Tailwind `@apply` directives and theme token references (`theme(...)` or `var(--...)`) instead of hardcoded values, so the design system is the single source of truth.
21. As a developer, I want the style toggle to add/remove the `dark` class on `<html>` so the CSS variable system switches themes automatically.
22. As a user, I want the facility detail pop-in animation preserved after migration (this can remain in component SCSS).

## Implementation Decisions

### Theme token mapping

Map the current dark palette into the spartan/shadcn CSS variable system as the `.dark` theme. Create a complementary light theme. The dark mapping:

| Token | Current value | Purpose |
|-------|--------------|---------|
| `--background` | `#0f0f23` | Page/app background |
| `--card` | `rgba(20, 20, 40, 0.94)` | Card/panel surface |
| `--primary` | `#3a7ca5` | Primary action, focus rings, slider accent |
| `--primary-foreground` | `#ffffff` | Text on primary |
| `--accent` | `#81c3d7` | Hover links, secondary highlights |
| `--muted-foreground` | `rgba(255,255,255,0.5)` | Secondary text, labels |
| `--foreground` | `#e0e0e0` | Primary text |
| `--border` | `rgba(255,255,255,0.12)` | Default borders |
| `--input` | `rgba(255,255,255,0.08)` | Input backgrounds |
| `--destructive` | `#e63946` | Error states |
| Custom: `--highlight` | `#ffd60a` | Facility highlight (gold/amber) |

### Font configuration

Add to Tailwind config (via `@theme` or CSS):
- `font-sans` → `"PT Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- `font-serif` → `"Playfair Display", serif`

### Component-to-helm mapping

| Current element | Spartan helm component |
|----------------|----------------------|
| Login `<input>` | `hlm-input` |
| Login `<button>` | `hlm-button` |
| Login card wrapper | `hlm-card` |
| Toolbar `<select>` (×4) | `hlm-select` |
| Race multi-select | `hlm-popover` + `hlm-checkbox` |
| Opacity `<input type="range">` | `hlm-slider` (if available) or Tailwind-styled range |
| Theme toggle button | `hlm-button` variant |
| Tract/facility/legend panels | `hlm-card` wrapped in map overlay pattern |
| Future page overlays | `hlm-sheet` / `hlm-dialog` |

### Map overlay card pattern

Create a reusable approach (CSS class or wrapper component) that layers on top of `hlm-card`:
- Semi-transparent background using `--card` token with alpha
- `backdrop-filter: blur(8px)`
- Absolute positioning within the map host
- Appropriate z-index stacking
- The map itself always sits at the lowest z-index; all UI chrome layers above it

### SCSS approach

Component SCSS files are encouraged. They should:
- Use `@apply` with Tailwind utilities where it improves readability
- Reference theme tokens via `var(--token)` or `theme()` — never hardcode colors
- Keep animations and complex selectors in SCSS (not crammed into template classes)
- Avoid duplicating styles that a helm component already provides

### Style toggle

- The `MapCoreService.toggleStyle()` already exists (hidden behind a `.hide` class)
- Surface it as a visible `hlm-button` in the toolbar
- Toggle `dark` class on `document.documentElement` and persist preference
- The Mapbox base style toggle (light/dark map tiles) can stay coupled to this

## Testing Decisions

### Philosophy

Test what the libraries make easy to test. If a test adds meaningful coverage cheaply, include it. If it requires complex DOM mocking or visual regression tooling, skip it.

### What to test

- **Smoke rendering**: Each migrated component renders without errors (existing spec files already do this pattern — extend them)
- **Filter propagation**: Toolbar filter changes still propagate through `FilterService` to the map layers (existing behavioral tests cover this — ensure they still pass)
- **Theme toggle**: Clicking the toggle adds/removes `dark` class on the root element
- **Login flow**: Form submission still calls `AuthService.login()` with the input value

### What NOT to test

- Visual appearance / pixel-level accuracy (no visual regression tooling in place)
- Internal spartan.ng component behavior (that's the library's job)
- Mapbox GL interactions (already excluded, stays excluded)

### Prior art

Existing spec files (`toolbar.spec.ts`, `login.spec.ts`, `map.spec.ts`, etc.) use Angular TestBed with minimal DOM assertions. Follow the same pattern.

## Out of Scope

- Mapbox GL map rendering, tile styles, or layer logic — the map container and its Mapbox interactions are untouched
- New features or pages — this PRD covers migrating existing UI only (though it establishes patterns for future pages)
- Data pipeline or API changes
- Wave 2 features (feasibility calculator, financial projections)
- Responsive / mobile layout — the app gates at 1024px and that gate remains
- Migrating from Google Fonts CDN to self-hosted fonts
- Adding new filter controls or changing filter behavior

## Further Notes

- The spartan.ng CLI (`npx nx g @spartan-ng/cli:hlm`) can scaffold helm components. Use it to generate `hlm-button`, `hlm-input`, `hlm-card`, `hlm-select`, `hlm-popover`, `hlm-checkbox`, `hlm-slider`, `hlm-sheet`, and `hlm-dialog` into the project.
- The `@spartan-ng/brain/hlm-tailwind-preset.css` is already imported in `styles.scss` — this provides the base token structure.
- The existing `.postcssrc.json` with `@tailwindcss/postcss` is in place and working.
- Component migration order suggestion: global tokens/fonts first → login (simplest, isolated) → toolbar (most complex, most controls) → overlay card pattern → legend → tract detail → facility detail → sheet/dialog scaffolding for future use.
