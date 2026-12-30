---
title: "Checkpoint — Estado del Proyecto"
description: "Resumen ejecutivo de lo completado: infraestructura, migraciones, Edge Functions, mejoras y rediseño."
updated: 2026-12-30
---

# 📋 Checkpoint — Estado del Proyecto BoletoCoqueto (TicketFlow)

> **Fecha:** 30 de diciembre de 2026  
> **Sesión:** Corrección de envío de correos con QR (`send-ticket-email`) y consulta de reembolsos (`process-refund`) por error PostgREST `PGRST201` en relación ambigua `orders` → `profiles` (`orders_customer_id_fkey` vs `orders_checked_in_by_fkey`), consolidando además la auditoría defensiva previa (`034`–`037`, Angular `^22.3.4`, doorman multi-evento y fechas CDMX UTC-06).

---

## 🎨 Rediseño & Unificación Material Design 3 (Store, Admin y Backoffice) — Completado ✅

| App / Área | Estado | Alcance / Componentes | Notas |
|------------|:------:|-----------------------|-------|
| **Design System** | ✅ | `docs/03-design-system.md`, `tailwind.config.js` | Aubergine `#210B2C`, lavanda `#BC96E6`, ámbar `#FFD166`; tokens `light-*`, `dark-*`, `brand-*`, `gutter-*`, `bg-qr-surface` |
| **Store — Vistas principales** | ✅ | `navbar`, `footer`, `home`, `event-detail`, `my-tickets` | Hero con búsqueda, JSON-LD `MusicEvent`, Meta Pixel, QR `TICKETFLOW-AUTH-*` con superficie de alto contraste `bg-qr-surface` |
| **Store — Checkout 2 pasos (MXN)** | ✅ | `cart-summary.component.ts`, `payment.component.ts` | Flujo de checkout en **2 pasos restaurado en MXN** (`/checkout` carrito/cupón/invitado → `/checkout/payment` pago PayPal MXN) |
| **Store — Auth & Vistas secundarias** | ✅ | Flujo `PASSWORD_RECOVERY` + 10 vistas secundarias | Recuperación de contraseña con evento `PASSWORD_RECOVERY` de Supabase Auth y **10 vistas secundarias unificadas** a tokens M3 (`light-*`/`dark-*`) |
| **Admin App** | ✅ | 14 vistas secundarias + vistas Super-Admin | **Mocks eliminados** en favor de datos reales de Supabase; **14 vistas secundarias + super-admin unificadas** con tokens M3 BoletoCoqueto |
| **Backoffice App** | ✅ | 11 vistas completas | **11 vistas migradas** a tokens `light-*`/`dark-*` con modo oscuro/claro M3 y `ToastService` |
| **Suite de Tests (Jest)** | ✅ | Unit & integration tests en el monorepo | Suite de pruebas automatizadas con **Jest** verificando servicios, lógica de negocio y componentes clave |

> Se conservó toda la lógica funcional (Supabase, SEO, Pixel, PayPal, estado reactivo). Las maquetas estáticas de apoyo fueron eliminadas; la referencia visual es el Design System.

> N8N fue descontinuado; el correo se envía directo con Resend (`send-ticket-email`). Los mapas utilizan **Leaflet + OpenStreetMap** (sin API Key).

---

## 🟢 Completado y Funcional

### Infraestructura & Monorepo

| Item | Estado | Notas |
|------|--------|-------|
| Monorepo Nx 23 + Angular 22 | ✅ | Apps: `admin`, `store`, `backoffice`. Libs: `models`, `data-access`, `shared-ui` |
| TailwindCSS con design tokens | ✅ | Tokens Material Design 3 (`brand-*`, `light-*`, `dark-*`, `bg-qr-surface`); ver `03-design-system.md` |
| TypeScript estricto + path aliases | ✅ | `@ticketflow/models`, `@ticketflow/data-access`, `@ticketflow/shared-ui` |
| Suite de tests Jest | ✅ | Cobertura automatizada con Jest sobre servicios y flujos críticos del monorepo |
| Dependencias actualizadas | ✅ | `qrcode` + `@types/qrcode` (QR `TICKETFLOW-AUTH-*`), Leaflet/OSM para mapas, `manifest.webmanifest` para PWA offline |
| Build general verificado | ✅ | `nx run-many -t build` exitoso para los proyectos del monorepo |

### Supabase & Migraciones SQL

| Migración / Recurso | Estado | Descripción |
|---------------------|:------:|-------------|
| `20250101000000_initial_schema.sql` | ✅ Aplicada | Schema base, 14 tablas, enum `role_type`, RLS y funciones |
| `20250102000000_create_order_atomic.sql` | ✅ Aplicada | Creación atómica de órdenes y reservas |
| `20250103000000_ticket_validations.sql` | ✅ Aplicada | `ticket_validations` table y `validate_ticket_qr` base |
| `20250104000000_oauth_google_trigger.sql` | ✅ Aplicada | Trigger de usuarios con sincronización de `avatar_url` |
| `20250105000000_fix_user_roles_rls.sql` | ✅ Aplicada | RLS para auto-asignación de roles |
| `20250106000000_storage_rls_policies.sql` | ✅ Lista | Creación de buckets y políticas de almacenamiento |
| `20250107000000_validate_doors_open.sql` | ✅ Lista | Validación de horario de apertura de puertas (`doors_open`) |
| `20250108000000_search_events_function.sql` | ✅ Lista | Búsqueda full-text de eventos por nombre y artista |
| `20250109000000_doorman_role.sql` | ✅ Lista | Enum `'doorman'`, tablas `event_staff` + `staff_invitations`, RLS |
| `20250110000000_validate_with_doorman_auth.sql` | ✅ Lista | `validate_ticket_qr` con control de autorización para Doormen |
| `20250111000000_coupon_ticket_sku.sql` | ✅ Aplicada | Cupones asociados por SKU (`ticket_sku`) y descuento proporcional atómico |
| `20250112000000_artist_gallery.sql` | ✅ Aplicada | Columna `gallery_urls TEXT[]` en `artists` para multi-fotos |
| `20250119000000_artist_meta_pixel.sql` | ✅ Lista | Columna `meta_pixel_id TEXT` en `artists` para Pixel de Meta por artista |
| `20250120000000_fix_commission_pricing_model.sql` | ✅ Lista | Corrección del modelo de comisión (retención en lugar de sobrecargo) |
| `20250121000000_guest_checkout.sql` | ✅ Lista | **Guest Checkout (Fases 1 a 4):** `orders.customer_id` nullable, campos `guest_email`, `guest_name`, `access_token`, RLS token policy, RPC `get_order_by_access_token`, `DROP FUNCTION` explícitos para fix error 42725 y `create_order_atomic` actualizado |
| `20250113000000_super_admin.sql` | ✅ Aplicada | RPCs de Super-Admin: usuarios, roles, métricas globales y moderación de recintos |
| `20250114000000_refund_requests.sql` | ✅ Aplicada | Sistema de solicitudes de reembolso, RLS y RPCs de aprobación/rechazo atómico |
| `20250115000000_waitlist.sql` | ✅ Aplicada | Waitlist / lista de espera FIFO con RLS y RPCs |
| `20250116000000_payouts_and_settlements.sql` | ✅ Aplicada | Control de pagos a artistas, liquidaciones netas, datos bancarios/fiscales y dispersiones |
| `20250117000000_fix_super_admin_rpc_and_functions.sql` | ✅ Aplicada | Fixes de seguridad `is_admin`, ambigüedades en `get_all_artists_financial_overview` y permisos |
| `20250118000000_event_duration_and_expiration.sql` | ✅ Aplicada | Duración y expiración automática de eventos |
| `20250122000000_secure_checkout.sql` | ✅ Aplicada | Cotización en servidor (`calculate_checkout_quote`), `create_order_atomic` endurecido |
| `20250123000000_security_rls_and_rpc_fixes.sql` | ✅ Aplicada | Endurecimiento RLS, roles, `accept_staff_invitation`, `validate_ticket_qr`, reembolsos Super-Admin |
| `20250124000000_paypal_webhook_reconciliation.sql` | ✅ Aplicada | Tablas `paypal_payment_intents`, `paypal_webhook_events` y reconciliación |
| `20250125000000_add_event_address_and_maps.sql` | ✅ Aplicada | Dirección física y geolocalización (`address`, `latitude`, `longitude`) para Leaflet/OSM |
| `20250126000000_coupon_bogo_2x1.sql` | ✅ Aplicada | Tipo de cupón `bogo` (Ofertas 2x1) en enum y `calculate_checkout_quote` |
| `20250127000000_ticket_transfers.sql` | ✅ Aplicada | **027:** Tabla `ticket_transfers`, RLS (solo RPCs `SECURITY DEFINER`) y validación estricta de `recipient_email` (`/transfer/:token`) |
| `20250128000000_event_lineup_and_series.sql` | ✅ Aplicada | **028:** Tablas/columnas para `event_lineup` (múltiples artistas por evento con horarios) y `series` (eventos recurrentes) |
| `20250129000000_offline_access_doorman_rpc.sql` | ✅ Aplicada | **029:** RPC `SECURITY DEFINER` `get_event_offline_access_manifest` + política RLS `ticket_validations` para porteros (`doorman`) |
| `20250130000000_fix_create_order_atomic_search_path.sql` | ✅ Aplicada | **030:** Corrige `search_path = public, extensions` (`pgcrypto`) y elimina columna inexistente `subtotal` en `order_items` dentro de `create_order_atomic` |
| `20250131000000_security_hardening_and_audit_logs.sql` | ✅ Aplicada | **031:** Endurecimiento integral `SEC-01`–`SEC-14`: tablas `security_audit_logs` y `order_qr_secrets`, QR firmado `BC2`, `log_security_event()`, `check_security_anomalies()`, protección PII en `artists`, Storage RLS por dueño, `meta_pixel_id` numérico |
| `20250132000000_fix_anon_rls_artists_column_grants.sql` | ✅ Aplicada | **032:** Restringe políticas RLS de propietario/admin a `TO authenticated` y separa lectura pública de `event_lineup`, manteniendo 100% intacta la protección PII de `artists` para `anon` |

### Despliegue & Producción

| Aplicación / Servicio | Estado | Plataforma / URL |
|-----------------------|:------:|------------------|
| **Admin App** | ✅ Desplegado | Vercel (`admin.boletocoqueto.com`) |
| **Store App** | ✅ Desplegado | Vercel (`boletocoqueto.com`) |
| **Backoffice App** | ✅ Desplegado | Vercel |
| **Google OAuth Redirects** | ✅ Configurado | Supabase Dashboard & Google Cloud Console (`boletocoqueto.com`) |
| **Resend API & Dominio** | ✅ Configurado | Dominio verificado (DKIM/SPF/DMARC) y secrets en Supabase |
| **Alertas de Seguridad (`pg_net` → Resend)** | ✅ Activo | Trigger en `security_audit_logs` (`high`/`critical`) → Edge Function `security-alert` → correo inmediato |
| **Vercel Serverless SEO (`/api/*`)** | ✅ Desplegado | `/api/event-og` (proxy OG/JSON-LD por User-Agent) y `/api/sitemap` (`/sitemap.xml` dinámico) |
| **pg_cron Locks** | ✅ Programado | Supabase (`release-expired-locks` cada minuto) |

### Edge Functions (Supabase Deno — 9 desplegadas)

| Función | Estado | Descripción |
|---------|--------|-------------|
| `create-paypal-order` | ✅ Desplegada | Crea órdenes PayPal en MXN para usuarios autenticados e invitados con CORS endurecido e idempotencia |
| `create-order` | ✅ Desplegada | Verifica pago PayPal, ejecuta `create_order_atomic`, firma QR `BC2` y dispara `send-ticket-email` |
| `apply-coupon` | ✅ Desplegada | Valida y calcula cupones globales, por evento, por SKU y 2x1 (`bogo`) con CORS endurecido |
| `paypal-webhook` | ✅ Desplegada | Reconciliación fail-closed de eventos PayPal (`PAYMENT.CAPTURE.*`) con verificación criptográfica de firma |
| `process-refund` | ✅ Desplegada | Reembolsos reales vía PayPal Refund API (exclusivo Super-Admin) + actualización atómica + correo Resend |
| `send-ticket-email` | ✅ Desplegada | Correo M3 BoletoCoqueto con pase digital, QR generado localmente (sin terceros) y HTML escapado |
| `send-staff-invite` | ✅ Desplegada | Correo M3 BoletoCoqueto de invitación a porteros (`doorman`) hacia `admin.boletocoqueto.com` |
| `notify-waitlist` | ✅ Desplegada | Notificación FIFO en lote vía Resend para asistentes en lista de espera |
| `security-alert` | ✅ Desplegada | Recibe webhook `pg_net` desde `security_audit_logs` (`verify_jwt = false` + `x-webhook-secret`) y envía alerta por correo vía Resend |

### Mejoras Implementadas

| # | Área | Mejora | Componentes Involucrados |
|---|------|--------|--------------------------|
| **M1** | Admin | Validación de aforo del Venue | `ticket-type-form.component.ts`, `ticket-type-list.component.ts` |
| **M2** | Admin | Validación de `doors_open` en escáner | `access-control.service.ts`, `access-control.component.ts` |
| **M3** | Store | Generador QR real de alta densidad (H) | `qr.utils.ts`, `ticket-detail.component.ts`, `my-tickets.component.ts` |
| **M4** | Ambas | Foto de Gmail en Topbar & Navbar | `auth.service.ts`, `topbar.component.ts`, `navbar.component.ts` |
| **M5** | Store | Fix retorno a compra post-login | `event-detail.component.ts` |
| **M6** | Store | Buscador por nombre de artista | `search.service.ts`, migración 008 |
| **M7** | Admin | Rol y flujo Doorman completo | `doorman.guard.ts`, `event-staff.*`, `accept-invite.*`, `sidebar.*` |
| **M8** | Admin + Store + DB | Cupones por SKU + Fix visibilidad eventos | `coupon-form.*`, `coupon-list.*`, `apply-coupon`, `search.service.ts` |
| **M9** | Admin + Store + DB | Perfil de artista con biografía y galería multi-fotos | `artist-form.*`, `artist-detail.*`, `event-detail.*`, `search-results.*`, migración 012 |
| **M10** | Store | SEO dinámico, 404, Sitemap XML, Gracias, Privacidad y Alt texts | `seo.service.ts`, `not-found.*`, `thank-you.*`, `privacy-policy.*`, `sitemap.xml` |
| **M11** | Admin + DB | Módulo de Super-Admin (Métricas globales, moderación de recintos, roles de usuario) | `super-admin.*`, `super-admin.guard.ts`, `venue-moderation.*`, `user-management.*`, migración 013 |
| **M12** | Admin + Store + DB | Gestión de Reembolsos (Solicitud post-venta, aprobación/rechazo atómico, devolución de stock y anulación de QR) | `refunds.*`, `my-tickets.*`, `ticket-detail.*`, migración 014 |
| **M13** | Admin + Store + DB | Waitlist / Lista de Espera (Suscripción a eventos agotados, cola FIFO, panel de organizador y notificaciones) | `waitlist.service.*`, `ticket-selector.*`, `my-tickets.*`, `event-waitlist.*`, migración 015 |
| **M14** | Admin + DB | Facturación y Control de Pagos a Artistas (Portal de finanzas, balance neto, dispersiones Super-Admin y datos bancarios) | `finances.*`, `admin-payouts.*`, migración 016 |
| **M15** | Admin + Store + DB | Meta Pixel por Artista (Tracking de `ViewContent`, `InitiateCheckout` y `Purchase` desde campañas de redes sociales) | `meta-pixel.service.ts`, `artist-form.*`, `event-detail.*`, `thank-you.*`, migración 019 |
| **UX-1** | Store + Admin | Skeleton Screens / Estados de carga | `skeleton.ts`, `home.component.ts`, `search-results.component.ts`, `dashboard.component.ts` |
| **UX-2** | Store + Admin | Toast Notifications Contextuales | `toast.ts`, `app.html`, `admin-shell.component.ts`, `artist-form.component.ts`, `event-form.component.ts` |
| **UX-3** | Store | Confirmación de Compra Animada (Canvas Confetti, Resumen de Pago & Toast) | `thank-you.component.ts` |
| **UX-4** | Store | Cuenta Regresiva Mejorada en Carrito & Alertas de Expiración | `countdown-timer.component.ts`, `cart-summary.component.ts`, `payment.component.ts` |
| **UX-5** | Store | Compartir Evento en Redes Social (Native Share, Copiar Enlace, WhatsApp, X, FB) | `event-detail.component.ts` |
| **UX-6** | Store | Filtros de Búsqueda Colapsables en Móvil (Slide-Over Drawer) | `search-results.component.ts`, `filter-panel.component.ts` |
| **UX-7** | Store + Admin | Modo Oscuro / Dark Mode Toggle & Preference Reactivo | `theme.service.ts` (Angular `effect()`), `styles.css` (Reglas globales `.dark`), `navbar.component.ts`, `topbar.component.ts`, `admin-shell.component.ts` |
| **UX-8** | Store | Preview del QR con Candado Previo al Pago | `cart-summary.component.ts`, `payment.component.ts` |
| **UX-9** | Admin | Dashboard del Artista con Gráficas de Ventas | `dashboard.component.ts` |
| **UX-10** | Store + Admin | Componente de Estado Vacío Ilustrado (`tf-empty-state`) | `empty-state.ts`, `search-results.component.ts`, `my-tickets.component.ts`, `event-list.component.ts` |
| **UX-11** | Store + Admin | Transiciones de Navegación Fluidas (View Transitions API) | `app.config.ts`, `app.css` |
| **M16** | Store + Admin + DB | Corrección del Modelo de Precios y Retención de Comisión (El comprador paga exactamente el precio del artista; la comisión se retiene del saldo neto) | `checkout.service.ts`, `cart-summary.*`, `payment.*`, `send-ticket-email`, migración 020 |
| **UI** | Store | Fix contenedor contador de boletos | `ticket-selector.component.ts` |
| **GC-1** | DB | Migración 021 Guest Checkout (`orders.customer_id` NULLABLE, `guest_email`, `guest_name`, `access_token`, RLS, RPC `get_order_by_access_token`) | `20250121000000_guest_checkout.sql`, `database.types.ts` |
| **GC-2** | Edge Functions | `create-paypal-order` & `create-order` actualizados con soporte de invitado; correo vía Resend directo (`send-ticket-email`) | `create-paypal-order/index.ts`, `create-order/index.ts` |
| **GC-3** | Store UI | Formulario e insumos de invitado en checkout (`guestEmail`/`guestName`), validaciones en `CheckoutService`, `PublicTicketComponent` y ruta pública `/ticket/:orderId` con token | `cart-summary.*`, `payment.*`, `checkout.service.ts`, `public-ticket.*`, `app.routes.ts` |
| **FIX-1** | DB SQL | Resolución de ambigüedad Postgres (error 42725) mediante `DROP FUNCTION` explícitos y corrección de columnas en migración 021 | `20250121000000_guest_checkout.sql` |
| **FIX-2** | Store App | Corrección de firmas TypeScript estrictas (`TS2322`) en `finalizeOrder` y diagnósticos Angular (`NG8107`) para compilación limpia en Vercel | `checkout.service.ts`, `my-tickets.component.ts` |
| **M3-ALL** | Store + Admin + Backoffice | Unificación M3 completa: Store (checkout 2 pasos MXN, QR `TICKETFLOW-AUTH-*` + `bg-qr-surface`, `PASSWORD_RECOVERY`, 10 vistas secundarias), Admin (mocks eliminados, 14 vistas secundarias + super-admin) y Backoffice (11 vistas con `light-*`/`dark-*`) | `apps/store`, `apps/admin`, `apps/backoffice`, `tailwind.config.js` |
| **TEST-1** | Monorepo | Suite de tests automatizados con Jest para servicios y componentes críticos | `*.spec.ts`, configuración Jest Nx |
| **P4-1** | Store + DB | Transferencia segura de boletos entre usuarios vía enlace con token | `20250127000000_ticket_transfers.sql`, `/transfer/:token`, `my-tickets.*` |
| **P4-2** | Admin | Modo offline (PWA + caché local SHA-256) para Control de Acceso | `offline-access-cache.service.ts`, `manifest.webmanifest`, `access-control.*` |
| **P4-3** | Admin + Store + DB | Múltiples artistas por evento (`event_lineup`, co-headlining y horarios) y series / eventos recurrentes (`series`, `createRecurringEvents`) | `20250128000000_event_lineup_and_series.sql`, `event-form.*`, `event-detail.*` |
| **SEC-B1/B2** | DB + Edge + Apps + Vercel | Endurecimiento completo `SEC-01`–`SEC-15`: QR firmado `BC2`, CORS estricto, webhook fail-closed, HTML escape, Meta Pixel sin `innerHTML`, Storage RLS por propietario, headers HTTP/CSP, `security_audit_logs` + alertas en tiempo real (`security-alert`) | `031`, `032`, `_shared/security.ts`, `security-alert`, `vercel.json`, `qr.utils.ts` |
| **SEO-S1/S2** | Store + Vercel API | Meta Pixel `Purchase` en MXN, JSON-LD/OG completos (`og-default.jpg`), atribución UTM, CRO móvil/CWV, proxy OG `/api/event-og`, `/sitemap.xml` dinámico (`/api/sitemap`) y landing B2B `/vender` con calculadora MXN y `FAQPage` JSON-LD | `api/event-og.js`, `api/sitemap.js`, `sell-tickets.component.ts`, `vercel.json`, `seo.service.ts` |
| **BO-SEC** | Backoffice | Panel de Auditoría de Seguridad (`/security`) con KPIs, filtros por severidad/búsqueda/fechas `dd/MM/yyyy`, escaneo `check_security_anomalies()`, auto-refresh 30s, inspector JSON, exportación CSV segura y suite Jest | `security-audit.component.ts`, `backoffice.service.ts`, `backoffice/jest.config.cts` |
| **UX-13** | Shared UI + Admin + Store | Componente compartido `<tf-date-time-input>` con formato estricto **`dd/MM/yyyy`** y **24h (`HH:mm`)** independiente del idioma del navegador | `date-time-input.ts`, `event-form.*`, `coupon-form.*`, `filter-panel.*` |
| **FIX-3** | Store + Admin + Vercel | Fix bloqueo 403 en tiles de OpenStreetMap: `Referrer-Policy: strict-origin-when-cross-origin` global (manteniendo `no-referrer` en `/ticket/*`, `/transfer/*` y `/accept-invite/*`) + URL oficial `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | `vercel.json`, `venue-map.component.ts`, `map-picker.component.ts` |
| **SEC-AUDIT** | DB + Edge + Apps + Vercel | Auditoría defensiva integral (migraciones `034`–`037`): aislamiento PII de `artists` para `authenticated` (`get_my_artist_profile`, `is_artist_owner`), revocación de `INSERT` directo en `ticket_validations`, `orders.legacy_qr_allowed = false` en órdenes nuevas/transferidas, `pg_advisory_xact_lock` en `reserve_tickets`, `SET search_path` en `get_doorman_event_id`/`search_published_events`, endurecimiento de `is_admin(UUID)`, `REVOKE` en 5 RPCs y 8 tablas privadas, `order.status = 'confirmed'` en reembolsos, `currency_code = 'MXN'` en `paypal-webhook`, `MetaPixelService` con `disablePushState` + guard de rutas con token, `Referrer-Policy: no-referrer` completo, CSP acotada a `unpkg.com/leaflet@1.9.4/`, eliminación de `Function()` eval y `superAdminGuard` muerto, `robots.txt` con `/transfer/` y `pg_cron` para `check_security_anomalies()` | `034`, `035`, `036`, `037`, `meta-pixel.service.ts`, `supabase.service.ts`, `artists.service.ts`, `event-staff.service.ts`, `vercel.json`, `api/event-og.js`, `api/sitemap.js`, `robots.txt`, Edge Functions |
| **FIX-4** | DB + Edge + Admin | Doorman multi-evento sin empalme de horario (`036`), fechas en hora de México (`America/Mexico_City` UTC-06) en correos e invitaciones, y desambiguación FK `profiles!event_staff_user_id_fkey` (`PGRST201`) | `036`, `send-staff-invite`, `send-ticket-email`, `notify-waitlist`, `accept-invite.component.ts`, `event-staff.service.ts`, `access-control.service.ts` |
| **DEPS-22.3** | Monorepo | Actualización de runtime Angular a `^22.3.4` (`@angular/compiler-cli@^22.3.4`) + `npm audit fix`, realineación de `nx@23.1.1`, `@angular-devkit/architect@~0.2200.9` y `jest@~30.3.0`; **6/6 builds y 23 suites / 111 tests en verde** | `ticketflow/package.json`, `ticketflow/package-lock.json` |
| **FIX-5** | Edge Functions | Fix de correos QR no enviados (`send-ticket-email`) y consulta de reembolsos (`process-refund`): desambiguación de FK `profiles:profiles!orders_customer_id_fkey(display_name)` ante error PostgREST `PGRST201` (ambigüedad entre `customer_id` y `checked_in_by`) | `send-ticket-email/index.ts`, `process-refund/index.ts` |

---

## 🎟️ Estado de Guest Checkout (Completado ✅)

| Fase | Componente | Estado | Detalles |
|------|------------|:------:|----------|
| **Fase 1** | Base de Datos (Migración 021) | ✅ Completado | Tabla `orders` actualizada, RPC `get_order_by_access_token` y `create_order_atomic` adaptados |
| **Fase 2** | Edge Functions | ✅ Completado | Auth opcional, soporte para `guestEmail`/`guestName` y envío de correo directo con Resend |
| **Fase 3** | Store UI | ✅ Completado | Formulario e insumos de invitado en checkout (`guestEmail`/`guestName`), validaciones, `PublicTicketComponent` y ruta pública `/ticket/:orderId` con token |
| **Fase 4** | Correo vía Resend | ✅ Completado | `create-order` invoca `send-ticket-email` (Resend directo) |

---

## 🏗️ Pendientes de Infraestructura & Producción (Próxima Sesión)

1. **PayPal Live Credentials & Webhook Live (P0 — antes de abrir venta en marzo 2027):**
   * **Sandbox (Completado ✅ 2026-12-30):** Webhook registrado con `PAYPAL_WEBHOOK_ID` (fail-closed) y prueba E2E completa verificada (compra, correo QR `BC2`, descarga `.png`, `doors_open` + check-in, solicitud/aprobación de reembolso en Backoffice, reembolso real en PayPal y restauración de stock). Ajustado `paypal-webhook` para registrar reembolsos autorizados desde Backoffice como `info` (`paypal_refund_webhook_confirmed`) en lugar de falso positivo `critical`.
   * **Live (pendiente para salida a cobro real):** Cambiar `PAYPAL_MODE=live`, actualizar `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` en Supabase Secrets y `paypal_client_id` en `platform_settings`, registrar el webhook en la App Live de PayPal y actualizar `PAYPAL_WEBHOOK_ID`.
2. **Google Search Console & Validación SEO Post-Despliegue (Completado ✅):**
   * Verificado `/sitemap.xml` dinámico (4 rutas base + eventos publicados) y `/api/event-og` (User-Agent rewrite activo).
   * Sitemap enviado en Google Search Console (`google922e3e48e2126969.html`).
   * Validados Rich Results (`BreadcrumbList`, `MusicEvent` en MXN, `Organization` y `FAQPage` en `/vender`) y vistas previas OG en WhatsApp, Facebook Sharing Debugger y OpenGraph.xyz.
3. **Automatización periódica de anomalías (Completado ✅):**
   * Migración `037` aplicada en Supabase: job `pg_cron` (`ticketflow_check_security_anomalies`) ejecutando `SELECT public.check_security_anomalies();` cada 5 minutos.
4. **Mantenimiento futuro de devDependencies (opcional):**
   * Cuando se planifique subir el monorepo a Nx 24 (`npx nx migrate latest`), se cerrarán los avisos residuales de `devDependencies` (`nx`/`@angular/build`). Producción (`@angular/*@22.3.4`) ya está parchada.

---

## 📁 Documentos Clave de Gestión

| Documento | Propósito |
|-----------|-----------|
| [`07-supabase-setup.md`](./07-supabase-setup.md) | Configuración de Supabase y Edge Functions |
| [`11-post-mvp-improvements.md`](./11-post-mvp-improvements.md) | Especificación técnica detallada de mejoras |
| [`10-backlog.md`](./10-backlog.md) | Backlog maestro con prioridades P0–P4 y métricas |
| [`09-checkpoint.md`](./09-checkpoint.md) | Resumen ejecutivo del estado del proyecto y especificación de nuevos módulos |

