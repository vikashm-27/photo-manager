# Mementa Editorial UI Reference

Follow these rules for every user-facing surface in `client/` so Mementa feels like a luxury fine-art print house rather than a generic tech dashboard.

## 1. Color Tokens (Strict)
Map CSS variables and Tailwind tokens to these exact hex values:

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg-canvas` | `#FAF9F6` | Page background (Warm Alabaster) |
| Elevated Surface | `--bg-surface` | `#FFFFFF` | Cards, drawers, modals, inputs |
| Hairline Border | `--border-hairline` | `#E7E5E0` | 1px dividers, card outlines, table rules |
| Deep Ink | `--text-primary` | `#141413` | Primary typography, primary pill buttons, icons |
| Muted Slate | `--text-secondary` | `#6B6964` | Subtitles, timestamps, helper labels |
| Champagne Bronze | `--accent-bronze` | `#A68B6B` | Sparingly: active hearts, selected badges, viewfinder accents |
| Status Ink | `--status-error` | `#9E3B33` | Muted editorial crimson for destructive/error states |

## 2. Typography & Spacing
- **Display & Headings:** `Cormorant Garamond` or `Playfair Display` (serif) for hero headlines, wedding couple names, and gallery cover titles. Use refined italic emphasis sparingly (one phrase per headline).
- **UI & Controls:** `Plus Jakarta Sans` or `Inter` (geometric sans) for buttons, navbars, forms, and studio settings.
- **Counters & Quotas:** Always apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to storage meters, selection counters (`148 / 350`), and pricing figures.
- **Whitespace:** Prioritize generous breathing room (`py-16` to `py-24` on marketing sections, `p-6` to `p-8` on studio cards).

## 3. Component & Motion Standards
- **Borders over Shadows:** Separate cards and panels with crisp `1px solid #E7E5E0` borders instead of heavy drop shadows. Only floating elements (lightbox controls, proofing pill, modals) may use a subtle shadow (`0 8px 30px rgba(20, 20, 19, 0.06)`).
- **Buttons:** Primary actions are solid `#141413` pills (`rounded-full`) with `#FAF9F6` text; secondary actions use `#FFFFFF` fill with `#E7E5E0` border and `#141413` text.
- **Icons:** Use `lucide-react` at `strokeWidth={1.5}` for hairline elegance.
- **Motion:** Keep `framer-motion` transitions unhurried and restrained (`200ms–320ms`, cubic-bezier `[0.22, 1, 0.36, 1]`). Use smooth fade-ups on image load and a subtle scale pulse (`1 -> 1.15 -> 1`) on hearting a photo.

## 4. Surface-Specific Rules
- **Landing Page (`/`):** Lead with B2B studio acquisition (`Start Free Studio` + `Explore Live Sample`). Keep guest `"Gallery Code"` access in the navbar or a clean modal—never let it overshadow studio signup.
- **Client Galleries (`/g/:slug`):** Step back visually so wedding photography is the hero. Respect white-label overrides: render the studio's uploaded logo and accent color when configured, and hide Mementa footer branding on Studio Pro plans.
- **Mobile-First Guest View:** Ensure the `"Find My Photos"` selfie button, lightbox swipe gestures, and photo download buttons sit comfortably within thumb reach on mobile WhatsApp in-app browsers.
- **Brand Config:** Never hardcode `"Vikash Studios"` or `"Mementa"` directly in JSX—always import from `client/src/config/brand.ts` (`BRAND.name`, `BRAND.tagline`, `BRAND.rootDomain`).

## 5. Do Not
- Do NOT use purple/blue startup gradients, neon glows, glassmorphism clutter, or bouncy cartoon animations.
- Do NOT add thick dark borders, saturated primary red/blue buttons, or dense multi-column admin tables where clean list cards work better.
- Do NOT ship placeholder copy like `[Studio Name]` or `Lorem ipsum` in production components.
