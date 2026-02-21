# Palette's Journal 🎨

*CRITICAL UX/accessibility learnings only.*

## 2024-07-25 - Icon-Only Buttons Missing ARIA Labels
**Learning:** Multiple components use icon-only buttons (`<button><SomeIcon /></button>`) without an `aria-label`. This makes them inaccessible to screen reader users, who hear them as 'button' with no context. This was found in `BackButton`, `HelpButton` (modal close), and `NotificationBell` (dropdown close).
**Action:** When creating or modifying components, specifically look for icon-only buttons and ensure they have a descriptive `aria-label` to provide context for assistive technologies.
