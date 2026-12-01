---
name: "BoletoCoqueto — Design System"
title: "Design System"
updated: 2026-11-30
description: "Material Design 3 system for BoletoCoqueto (boletocoqueto.com), connecting independent LATAM artists and live-show audiences across the Store and Admin apps."
---

## Overview

**BoletoCoqueto** (`boletocoqueto.com`) is a ticketing platform built for independent musicians, comedians, theater performers, and event organizers across Latin America. The design system unifies two Angular applications—the **Store App** (public event discovery, 15-minute optimistic ticket reservation, PayPal checkout, and QR ticket wallet) and the **Admin App** (artist profile, venue mapping, event publishing, real-time sales dashboard, coupons, payouts, and mobile QR doorman access control).

The visual style blends **Material Design 3 tonal structure** with a **playful, high-contrast live-stage personality**. Deep aubergine surfaces evoke an intimate concert venue, radiant lavender softens secondary controls and containers, and golden amber spotlights key calls to action, prices, and celebratory moments. Both light mode (default) and dark mode are first-class citizens.

---

## Colors

The palette is anchored by three Material Design 3 seed colors—Deep Aubergine (`#210B2C`), Radiant Lavender (`#BC96E6`), and Golden Amber (`#FFD166`)—evolving the earlier neon-cyan prototype palette into an accessible, cohesive M3 system.

- **Primary (`#210B2C` light / `#DCBCE7` dark):** Brand anchor used for primary action buttons (*Comprar Boletos*, *Publicar Evento*), active links, and key numerical metrics.
- **Secondary (`#BC96E6` light / `#DBB8FF` dark):** Radiant lavender for secondary actions, soft filter chips, and supportive UI containers.
- **Tertiary / Accent (`#FFD166` light / `#EDC157` dark):** Golden amber reserved for high-visibility CTAs (*Crear Cuenta*, *Comenzar a Vender*), featured badges, and positive/published status indicators.
- **Inverse Surface (`#210B2C`):** Used for dark navigation bars, hero banners, footers, and the Admin sidebar in light mode, paired with `inverse-on-surface` (`#FDFAFF`) text and `tertiary` highlights.
- **Semantic Error (`#B3261E` light / `#FFB4AB` dark):** Used strictly for destructive actions, sold-out/cancelled states, and validation errors, always paired with an icon or text label.

```yaml
colors:
  brand-aubergine: "#210B2C"
  brand-lavender: "#BC96E6"
  brand-amber: "#FFD166"
  light:
    primary: "#210B2C"
    on-primary: "#FFFFFF"
    primary-container: "#EDE1F8"
    on-primary-container: "#210B2C"
    secondary: "#BC96E6"
    on-secondary: "#210B2C"
    secondary-container: "#F4ECFD"
    on-secondary-container: "#2D0F3C"
    tertiary: "#FFD166"
    on-tertiary: "#210B2C"
    tertiary-container: "#FFF3CC"
    on-tertiary-container: "#382A00"
    surface: "#FDFAFF"
    on-surface: "#210B2C"
    surface-variant: "#F0E8F7"
    on-surface-variant: "#4B3C55"
    surface-container-low: "#FAF6FE"
    surface-container: "#F6F0FC"
    surface-container-high: "#F0E9F8"
    inverse-surface: "#210B2C"
    inverse-on-surface: "#FDFAFF"
    error: "#B3261E"
    on-error: "#FFFFFF"
    error-container: "#F9DEDC"
    on-error-container: "#410E0B"
    outline: "#82738C"
    outline-variant: "#D4C8E0"
  dark:
    primary: "#DCBCE7"
    on-primary: "#3E2749"
    primary-container: "#3E2749"
    on-primary-container: "#F6D9FF"
    secondary: "#DBB8FF"
    on-secondary: "#401E66"
    secondary-container: "#5A3881"
    on-secondary-container: "#EFDBFF"
    tertiary: "#EDC157"
    on-tertiary: "#3F2E00"
    tertiary-container: "#5B4300"
    on-tertiary-container: "#FFDF9B"
    surface: "#151315"
    on-surface: "#E7E1E4"
    surface-variant: "#4B454C"
    on-surface-variant: "#CEC3CD"
    surface-container-low: "#1D1B1D"
    surface-container: "#211F21"
    surface-container-high: "#2C292C"
    inverse-surface: "#E7E1E4"
    inverse-on-surface: "#322F32"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    outline: "#978E97"
    outline-variant: "#4B454C"
```

---

## Typography

**Quicksand** (weights 300–700) is the primary typeface across both apps, giving headlines and interface copy a warm, approachable geometric character without sacrificing legibility on mobile ticket screens. **JetBrains Mono** is paired for tabular prices, ticket SKUs, order IDs, coupon codes, and the 15-minute checkout countdown timer so figures align cleanly.

- **Weight constraint:** Quicksand supports up to `700` (bold); never use `800` or `900`.
- **Icons:** Font Awesome 6 (`fa-solid` for active navigation, primary buttons, and status; `fa-regular` for secondary actions). Always pair icon-only buttons with `aria-label`.

Icons: Font Awesome 6

```yaml
typography:
  display-lg:
    fontFamily: "Quicksand"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Quicksand"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Quicksand"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Quicksand"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Quicksand"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Quicksand"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Quicksand"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Quicksand"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Quicksand"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

---

## Layout & Spacing

The layout uses a **4px/8px base spacing rhythm** with a centered `1280px` (`max-w-7xl`) container and responsive horizontal padding (`16px` mobile, `24px` tablet, `32px` desktop).

- **Store App:** 1-column mobile (`0px`), 2-column tablet (`640px`), and 3-column desktop (`1024px`) event card grid with `24px` (`gutter-lg`) gaps.
- **Admin App:** Fixed `256px` (`w-64`) dark `inverse-surface` sidebar on desktop (collapsible drawer on mobile) paired with a fluid main workspace and a 4-column KPI dashboard grid (`16px` gap).
- **Component vs. Page Spacing:** Internal card and button padding stays within `8px`–`16px`, while section breaks use `32px`–`48px` so grouped controls never float apart.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

---

## Elevation & Depth

Hierarchy relies primarily on **M3 tonal surface layering** (`surface` → `surface-container-low` → `surface-container` → `surface-container-high`) rather than heavy drop shadows.

- **Cards & Containers:** Rest on `surface-container` with a subtle `1px` `outline-variant` border. On hover, event cards lift subtly using an aubergine-tinted ambient shadow (`0 8px 24px -4px rgba(33, 11, 44, 0.10)`).
- **Navigation & Overlays:** The Store navbar uses `inverse-surface` at 95% opacity with `backdrop-blur-md` so event flyers glide softly beneath it. Modals, checkout drawers, and focus-trapped dialogs sit on `surface-container-high` over a dark scrim.

---

## Shapes

BoletoCoqueto uses **friendly, generously rounded corners** that echo physical concert passes and match Quicksand's rounded terminals.

- **Buttons & Inputs:** `12px` (`md`) for a tactile, approachable feel.
- **Event & Metric Cards:** `16px` (`lg`) with inner flyer thumbnails at `12px` (`md`).
- **Modals & Bottom Sheets:** `24px` (`xl`).
- **Status Badges & Filter Chips:** `9999px` (`full` pill).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

---

## Motion & Micro-interaction

Motion feels **snappy, upbeat, and purposeful**, reflecting live-event energy without slowing down ticket checkout.

- **Interactive Feedback:** Buttons, links, and nav items transition colors in `150ms` (`state-change`).
- **Card Hover:** Event cards elevate smoothly over `200ms` (`card-hover`).
- **Surfaces & Drawers:** Checkout drawers, modals, and toast notifications enter with an ease-out deceleration curve (`250ms`) and exit faster (`150ms`).
- **Celebration & Loading:** Order confirmation uses a one-shot canvas confetti burst; loading states use `animate-pulse` skeletons. All motion honors `prefers-reduced-motion` and animates only `transform` and `opacity` where possible.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  card-hover:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

---

## Voice & Content Strategy

BoletoCoqueto speaks in **warm, direct Latin American Spanish (Mexico)**—like an indie promoter who respects both the artist's craft and the fan's time.

- **Tone:** Energetic, transparent, and frictionless. Avoid stiff corporate phrasing (*"Estimado usuario, proceda a..."*) and overly slangy filler.
- **Capitalisation:** Sentence case for body copy, form labels, and descriptions; concise Title Case for primary action buttons (*Publicar Evento*, *Comprar Boletos*) and status badges (*Publicado*, *Borrador*, *Cancelado*, *AGOTADO* in uppercase for urgency).
- **Terminology:** Use *Boletos* (not *Entradas* or *Tickets*), *Recinto* / *Sede* (not *Venue*), *Localidad* (for ticket tier/SKU), and *Portero* (for door staff).
- **Button Grammar:** Always name the outcome (*Comprar Boletos*, *Aplicar Cupón*, *Solicitar Reembolso*, *Validar QR*), never generic *Aceptar* or *Enviar*.
- **States & Numbers:** Empty states explain what to do next (*"Aún no tienes boletos. Explora los próximos shows cerca de ti."*). Errors state what went wrong and the recovery action (*"Tu reserva de 15 minutos expiró. Selecciona tus boletos nuevamente."*). Prices display clearly in `$XXX.XX USD` with `font-mono`, and the 15-minute checkout countdown (`MM:SS`) always emits an accessible expiration state.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
