---
title: "BoletoCoqueto — Project Overview"
description: "Visión general, principios de arquitectura, roles, casos de uso MVP, comisiones y stack."
updated: 2026-12-06
---

# BoletoCoqueto — Project Overview & Architecture

> A ticket-selling platform with three Angular apps (Admin, Store and Backoffice) sharing a single Supabase project. (Nombre técnico del repositorio: *TicketFlow*.)

---

## Vision

**BoletoCoqueto** (`boletocoqueto.com`) connects independent artists with their audiences through a streamlined, role-based ticket platform. It consists of three separate Angular applications that share the same Supabase backend (moneda principal: **MXN**):

| App | Audience | Purpose |
|-----|----------|---------|
| **Admin App** (`apps/admin`) | Artists, Doormen & Admins | Create and manage events, venues, ticket types, coupons, access control and artist finances |
| **Store App** (`apps/store`) | End customers | Discover events, buy tickets in MXN, manage purchases and ticket transfers |
| **Backoffice App** (`apps/backoffice`) | Super-Admins | Platform governance: user roles, venue moderation, refund approvals, artist payouts and global metrics |

---

## Design System — Color Palette

Material Design 3 con personalidad de escenario. Especificación completa en [`03-design-system.md`](./03-design-system.md).

| Seed | Hex | Usage |
|------|-----|-------|
| Deep Aubergine (`brand-aubergine`) | `#210B2C` | Primary light, superficies inversas (navbar, footer, pase QR) |
| Radiant Lavender (`brand-lavender`) | `#BC96E6` | Secondary: chips, contenedores suaves |
| Golden Amber (`brand-amber`) | `#FFD166` | Tertiary: CTAs destacados, precios, badges positivos |

### Usage Guidelines
- Tokens `light-*` y `dark-*` (modo claro por defecto; modo oscuro de primera clase, clase `dark` en `<html>`)
- Tipografía: Quicksand; JetBrains Mono para precios, códigos y números de orden
- Acciones principales (comprar, guardar, publicar) usan `primary`; CTAs destacados usan `tertiary`
- Acciones destructivas o de urgencia usan `error`
- Nunca hardcodear colores: usar los tokens de `tailwind.config.js`

---

## Architecture Principles

### 1. Vertical Slicing
Every feature is a **self-contained vertical slice**:

```
feature-events/
├── event-list/          ← Component
├── event-form/          ← Component
├── event-detail/        ← Component
├── events.service.ts    ← Data access
├── event.model.ts       ← TypeScript interfaces
└── events.routes.ts     ← Lazy routes
```

No shared horizontal layers that span features (no global "components/" dumping ground). Cross-feature UI goes in `shared/ui/`.

### 2. Standalone Components (No NgModules)
Every component, pipe, and directive uses `standalone: true`. Routing uses `loadComponent` and `loadChildren` for lazy loading. Zero NgModules in this project.

### 3. Single Supabase Project
All three apps (`admin`, `store`, `backoffice`) connect to the same Supabase project using the same `ANON_KEY`. Row Level Security (RLS) enforces data isolation — artists see only their own data, customers see only their own orders, super-admins manage platform governance, and published events are visible to everyone.

### 4. Monorepo (Nx Workspace)
Apps and shared libraries live in one Nx monorepo. Build tooling (TypeScript paths, Tailwind config, type generation) is shared at the root level.

---

## System Architecture

```mermaid
graph TD
    subgraph "Client Layer"
        Admin["Admin App<br/>(Angular 22)<br/>apps/admin"]
        Store["Store App<br/>(Angular 22)<br/>apps/store"]
        Backoffice["Backoffice App<br/>(Angular 22)<br/>apps/backoffice"]
    end

    subgraph "Shared Libraries (libs/)"
        SharedUI["shared/ui<br/>Design System Components"]
        DataAccess["shared/data-access<br/>SupabaseService, AuthService"]
        Models["shared/models<br/>TypeScript interfaces"]
    end

    subgraph "Supabase (Single Project)"
        Auth["Auth<br/>(email + OAuth)"]
        DB["PostgreSQL<br/>RLS Enforced"]
        Storage["Storage<br/>artist-photos, event-flyers, venue-maps"]
        EdgeFunctions["Edge Functions<br/>create-order, create-paypal-order, apply-coupon, process-refund, etc."]
        Realtime["Realtime<br/>(future: live ticket counts)"]
    end

    subgraph "External Services"
        PayPal["PayPal SDK<br/>(payments & refunds in MXN)"]
        LeafletOSM["Leaflet / OpenStreetMap<br/>(venue & event maps)"]
        Resend["Resend API<br/>(transactional emails)"]
    end

    Admin --> SharedUI
    Admin --> DataAccess
    Admin --> Models
    Store --> SharedUI
    Store --> DataAccess
    Store --> Models
    Backoffice --> SharedUI
    Backoffice --> DataAccess
    Backoffice --> Models

    DataAccess --> Auth
    DataAccess --> DB
    DataAccess --> Storage
    DataAccess --> EdgeFunctions

    Store --> PayPal
    Admin --> LeafletOSM
    Store --> LeafletOSM
    EdgeFunctions --> Resend
```

---

## Role Hierarchy

```mermaid
graph TD
    Anonymous["Anonymous<br/>Browse published events"]
    Customer["Customer<br/>Browse + Buy tickets<br/>View own orders"]
    Artist["Artist<br/>Manage own events, venues, tickets, coupons<br/>View own sales dashboard"]
    Admin["Admin (Superuser)<br/>Full access to everything<br/>Can verify venues<br/>Manage platform settings"]

    Anonymous --> Customer
    Customer --> Artist
    Artist --> Admin
```

| Role | Registration | Source |
|------|-------------|--------|
| `anonymous` | Auto (unauthenticated) | — |
| `customer` | Register on Store App | `user_roles` |
| `artist` | Register on Admin App | `user_roles` |
| `admin` | Manual assignment | `user_roles` |

---

## Monorepo Structure

```
tickets/
├── apps/
│   ├── admin/                      # Artist management portal
│   │   └── src/
│   │       ├── app/
│   │       └── features/
│   │           ├── auth/
│   │           ├── dashboard/
│   │           ├── artists/
│   │           ├── events/
│   │           ├── venues/
│   │           └── tickets/
│   ├── store/                      # Public ticket store (MXN)
│   │   └── src/
│   │       ├── app/
│   │       └── features/
│   │           ├── auth/
│   │           ├── home/
│   │           ├── search/
│   │           ├── event-detail/
│   │           ├── checkout/
│   │           └── my-tickets/
│   └── backoffice/                 # Super-Admin governance portal
│       └── src/
│           ├── app/
│           └── features/
├── libs/
│   └── shared/
│       ├── ui/                     # Button, Card, Badge, StatCard, etc.
│       ├── data-access/            # SupabaseService, AuthService
│       └── models/                 # Shared TypeScript interfaces
├── supabase/
│   ├── migrations/                 # SQL migration files
│   ├── functions/                  # Edge Functions (Deno)
│   └── seed.sql                    # Catalog seed data
└── docs/                           # This documentation
```

---

## MVP Use Cases

### Admin App

| # | Feature | Use Case |
|---|---------|---------|
| 1 | Auth | Artist registers with email + password |
| 2 | Auth | Artist logs in |
| 3 | Artists | Artist creates/edits their own artist profile |
| 4 | Events | Artist creates a new event (draft) |
| 5 | Events | Artist edits event details |
| 6 | Events | Artist publishes an event |
| 7 | Venues | Artist selects an existing verified venue |
| 8 | Venues | Artist creates a new (unverified) venue |
| 9 | Venues | Artist picks a venue configuration for an event |
| 10 | Tickets | Artist creates ticket types with SKU, name, price, stock |
| 11 | Tickets | Artist creates coupons (courtesy / percentage / fixed) |
| 12 | Dashboard | Artist views event stats (sold, available, revenue) |

### Store App

| # | Feature | Use Case |
|---|---------|---------|
| 1 | Auth | Customer registers |
| 2 | Auth | Customer logs in |
| 3 | Search | Customer searches events by name, artist, venue, type |
| 4 | Search | Customer filters by date, type, venue |
| 5 | Event Detail | Customer views event info and available tickets |
| 6 | Checkout | Customer selects tickets (lock created, 15 min window) |
| 7 | Checkout | Customer applies a coupon code |
| 8 | Checkout | Customer completes payment via PayPal |
| 9 | My Tickets | Customer views purchased tickets |

---

## Commission Model

- **Currency**: **MXN** (Mexican Pesos)
- **Default rate**: 20% platform commission retained from the artist's net balance on every ticket sale (no surcharge added to the buyer)
- **Configurable**: stored in `platform_settings` table as `{ key: "commission_rate", value: 0.20 }`
- **Snapshotted**: the commission rate at purchase time is stored in `order_items.commission_rate` — historical records are accurate even if the rate changes later
- **Formula**:
  ```
  subtotal = sum(ticket_price × quantity)
  discount = coupon discount (if applied)
  total = subtotal - discount                    # Buyer pays exact net ticket price (sin sobrecargo)
  commission = (subtotal - discount) × commission_rate
  artist_payout = (subtotal - discount) - commission
  ```
- **Buyer total**: `total = subtotal - discount` (sin sobrecargo al comprador)
- **Artist payout**: `artist_payout = (subtotal - discount) - commission` (la comisión del 20% se retiene del saldo neto del artista; liquidaciones gestionadas en Backoffice; futuro: PayPal Payouts API)

---

## Tech Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Frontend Framework | Angular 22 | Standalone components, Signals (`admin`, `store`, `backoffice`) |
| State Management | Angular Signals | No NgRx for MVP |
| Styling | TailwindCSS | Tokens Material Design 3 (`light-*`, `dark-*`, `brand-*`) |
| Backend / DB | Supabase (PostgreSQL) | Single shared project |
| Auth | Supabase Auth | Email + Google OAuth |
| File Storage | Supabase Storage | 3 buckets |
| Serverless Logic | Supabase Edge Functions (Deno) | Orders, coupons, refunds, waitlist, webhooks, emails |
| Maps | Leaflet + OpenStreetMap | Interactive venue/event picker & map (sin API Key) |
| Payments | PayPal JS SDK v2 & Refund API | Checkout y reembolsos en MXN |
| Monorepo | Nx Workspace | Shared libs, path aliases, Jest test suite |
| Language | TypeScript 5+ | Strict mode |
| Scheduling | pg_cron | Expire ticket locks |

---

## Document Index

Ver también el índice en [`README.md`](./README.md).

| File | Contents |
|------|---------|
| [`01-prd.md`](./01-prd.md) | Product Requirements: qué se construye y para quién |
| [`02-architecture.md`](./02-architecture.md) | Arquitectura del sistema |
| [`03-design-system.md`](./03-design-system.md) | Design System Material Design 3 |
| [`04-database-schema.md`](./04-database-schema.md) | All table DDL, RLS policies, ERD diagram, indexes |
| [`05-admin-app.md`](./05-admin-app.md) | Admin app features, routes, components, services |
| [`06-store-app.md`](./06-store-app.md) | Store app features, checkout flow, PayPal integration |
| [`07-supabase-setup.md`](./07-supabase-setup.md) | Supabase config, Edge Functions, pg_cron, CLI setup |
| [`08-development-plan.md`](./08-development-plan.md) | Sprint roadmap, MVP checklist, setup guide |
| [`09-checkpoint.md`](./09-checkpoint.md) | Estado actual del proyecto |
| [`10-backlog.md`](./10-backlog.md) | Tareas pendientes por prioridad |
| [`11-post-mvp-improvements.md`](./11-post-mvp-improvements.md) | Mejoras posteriores al MVP |
| [`12-agents.md`](./12-agents.md) | Guía para agentes de IA |

