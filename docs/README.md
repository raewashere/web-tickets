---
title: "Documentación — BoletoCoqueto"
description: "Índice y convenciones de la documentación del proyecto."
updated: 2026-11-30
---

# Documentación — BoletoCoqueto (TicketFlow)

> `boletocoqueto.com` · Monorepo Nx · Angular 22 · Supabase

## Índice

| # | Documento | Contenido |
|---|-----------|-----------|
| 00 | [`00-project-overview.md`](./00-project-overview.md) | Visión general, roles, casos de uso MVP, comisiones y stack |
| 01 | [`01-prd.md`](./01-prd.md) | Product Requirements: usuarios, alcance, modelo de negocio, flujos |
| 02 | [`02-architecture.md`](./02-architecture.md) | Arquitectura, BD, Edge Functions, auth y despliegue |
| 03 | [`03-design-system.md`](./03-design-system.md) | Design System Material Design 3 (colores, tipografía, componentes) |
| 04 | [`04-database-schema.md`](./04-database-schema.md) | DDL, RLS, ERD e índices |
| 05 | [`05-admin-app.md`](./05-admin-app.md) | Blueprint del Admin App |
| 06 | [`06-store-app.md`](./06-store-app.md) | Blueprint del Store App |
| 07 | [`07-supabase-setup.md`](./07-supabase-setup.md) | Configuración de Supabase |
| 08 | [`08-development-plan.md`](./08-development-plan.md) | Roadmap y guía de setup |
| 09 | [`09-checkpoint.md`](./09-checkpoint.md) | Estado actual del proyecto |
| 10 | [`10-backlog.md`](./10-backlog.md) | Backlog por prioridad |
| 11 | [`11-post-mvp-improvements.md`](./11-post-mvp-improvements.md) | Mejoras posteriores al MVP |
| 12 | [`12-agents.md`](./12-agents.md) | Guía para agentes de IA |

## Convenciones

- **Nombres de archivo:** `NN-nombre-en-kebab-case.md`, en minúsculas y en inglés; el número indica el orden de lectura.
- **Encabezado obligatorio** (front matter): `title`, `description`, `updated` (fecha ISO).
- **Enlaces:** relativos (`./archivo.md`), sin rutas absolutas.
- **Diseño:** la fuente de verdad es [`03-design-system.md`](./03-design-system.md) y `ticketflow/tailwind.config.js`. No documentar hex sueltos en otros archivos sin referenciarlo.
- **Actualizar** `updated` y el [checkpoint](./09-checkpoint.md) al cerrar cada bloque de trabajo.
