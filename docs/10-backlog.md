---
title: "Backlog & TODO List"
description: "Backlog maestro con tareas pendientes por prioridad (P0–P4)."
updated: 2026-12-30
---

# Backlog & TODO List

> **Última actualización:** 30 de diciembre de 2026
> **Estado MVP:** Ciclo completo funcional y endurecido en Producción ✅ — En fase de validación final y mejoras post-MVP
>
> Este documento es el **backlog maestro** del proyecto. Contiene todas las tareas pendientes organizadas por prioridad.
> El detalle técnico de implementación de las mejoras está en [`11-post-mvp-improvements.md`](./11-post-mvp-improvements.md).

---

## 🔥 P0 — Crítico / Blockers de Producción

> Deben completarse **antes** de abrir la plataforma al público. Sin estas configuraciones, la producción está rota o incompleta.

- [x] **pg_cron: activar liberación de locks expirados**
  - **Completado:** Extensión `pg_cron` habilitada y job programado (`* * * * * SELECT release_expired_locks()`). Permite liberar automáticamente el stock reservado tras 15 minutos de inactividad en carritos abandonados.

- [x] **Supabase Auth → URLs de redirección para producción y Google OAuth**
  - **Completado:** URLs de redirección y OAuth configurados en Supabase Dashboard y Google Cloud Console.

- [x] **Despliegue de la Store y Admin en Vercel**
  - **Completado:** Tanto la aplicación de Tienda (`store`) como el panel de Administración (`admin`) se encuentran desplegados y operativos en Vercel.

- [x] **🔐 Seguridad del Checkout, RLS, Roles y Edge Functions (Migraciones 022 y 023) — desplegadas en Supabase**
  - **Migración 022 (`20250122000000_secure_checkout.sql`):** `calculate_checkout_quote` en servidor (con restricción SKU y validación de evento), `create_order_atomic` restringido a `service_role` con `p_expected_total`, verificación PayPal pre/post captura y auto-refund en `create-order`.
  - **Migración 023 (`20250123000000_security_rls_and_rpc_fixes.sql`):** bloqueo de auto-asignación de rol `admin` en `user_roles`, corrección del bypass anónimo `is_admin(NULL)` + revocación de `EXECUTE` a `anon` en RPCs administrativos, `SECURITY DEFINER` en `reserve_tickets` y `release_expired_locks` para invitados, RPC atómico `accept_staff_invitation` para porteros, endurecimiento de `validate_ticket_qr` (prefijo >= 8 chars + estado `refunded`), soporte de solicitud de reembolso para invitados (`p_access_token`) y aprobación de reembolsos exclusiva para Super-Admin (`process_refund_request`).
  - **Edge Functions desplegadas:** `create-paypal-order`, `create-order`, `apply-coupon`, `send-staff-invite`, `send-ticket-email` y `process-refund` (incluyendo notificación de aprobación/rechazo de reembolsos vía Resend).

- [x] **Unificar el canal de correo en Resend directo**
  - **Completado y desplegado:** `create-order` invoca `send-ticket-email` (Resend) como canal principal para **todas** las órdenes (registrados e invitados), incluyendo imagen QR (`BC2` / `TICKETFLOW-AUTH-<order_id>`) y botón directo a `/ticket/:id?token=...`. (N8N descontinuado: ya no se usa.)
  - **Fix `2026-12-27` (`PGRST201`, desplegado):** desambiguada la relación `orders` → `profiles` con `profiles:profiles!orders_customer_id_fkey(display_name)` en `send-ticket-email`.

- [x] **Reembolsos reales vía PayPal Refund API + Solicitud para Invitados + Notificación Resend**
  - **Completado y desplegado:** Edge Function `process-refund` desplegada; valida rol Super-Admin, ejecuta el reembolso monetario en PayPal (`POST /v2/payments/captures/{id}/refund`), actualiza el estado atómico vía `process_refund_request` y envía correo de resolución vía Resend. Conectada en `RefundsService` (Admin) y `BackofficeService` (Backoffice). Agregado modal y banner de solicitud de reembolso para invitados en `public-ticket.component.ts`.
  - **Fix `2026-12-27` (`PGRST201`, desplegado):** desambiguada la misma relación `orders(..., profiles:profiles!orders_customer_id_fkey(display_name))` en `process-refund`.

- [x] **Desplegar Backoffice en Vercel**
  - **Completado:** Aplicación `apps/backoffice` compilada y desplegada en Vercel con soporte completo de Modo Oscuro/Claro M3 y `ToastService`.

- [x] **Dominio Oficial & Verificación DNS en Resend API**
  - **Completado:** Dominio verificado en Resend (`DKIM`, `SPF`, `MX`, `DMARC`) y secrets configurados en Supabase Edge Functions (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `STORE_APP_URL` y `ADMIN_APP_URL`).

- [x] **🔐 Seguridad Hardening Bloques 1 y 2 (`SEC-01`–`SEC-15`) + Alertas en Tiempo Real — desplegado en producción**
  - **Migración 031 (`20250131000000_security_hardening_and_audit_logs.sql`):** cierre de escalación de privilegios, QR firmado criptográficamente (`BC2` + `order_qr_secrets`), `meta_pixel_id` numérico, protección PII column-level en `artists`, Storage RLS por propietario, tabla inmutable `security_audit_logs`, `log_security_event()` y `check_security_anomalies()`.
  - **Migración 032 (`20250132000000_fix_anon_rls_artists_column_grants.sql`):** alcance `TO authenticated` en políticas de propietario/admin preservando el bloqueo PII de `artists` para `anon`.
  - **Edge Functions & Alertas:** endurecimiento CORS, HTML escape, QR local y fail-closed en `paypal-webhook`; nueva Edge Function `security-alert` (`verify_jwt = false` + `x-webhook-secret`) conectada vía trigger `pg_net` en `security_audit_logs` con correos de alerta vía Resend verificados en vivo.
  - **Headers HTTP & Mapas (`vercel.json`):** `HSTS`, `CSP`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` global (y `no-referrer` en `/ticket/*`, `/transfer/*`, `/accept-invite/*`).

- [x] **🔐 Auditoría Defensiva de Seguridad Post-Hardening (Migraciones `034`–`037`) — desplegada y verificada en producción**
  - **Migración `034`:** aislamiento PII fiscal/contacto de `artists` frente a `authenticated`, eliminación de política cross-tenant en `ticket_validations`, `orders.legacy_qr_allowed` (QR `BC2` obligatorio en órdenes nuevas), serialización `reserve_tickets` por sesión y `SET search_path` en `get_doorman_event_id` y `search_published_events`.
  - **Migración `035`:** endurecimiento de `is_admin(UUID)`, `REVOKE EXECUTE` en RPCs no públicas, `email_confirmed_at` en `accept_ticket_transfer`, `REVOKE ALL FROM anon` en 8 tablas privadas, `order.status = 'confirmed'` en `process_refund_request` y topes/validaciones en `coupons` y `calculate_checkout_quote`.
  - **Migración `036`:** doorman multi-evento bloqueando únicamente empalmes de horario (`America/Mexico_City`).
  - **Migración `037`:** job `pg_cron` (`ticketflow_check_security_anomalies`) cada 5 minutos para `check_security_anomalies()`.
  - **Frontend, Edge & Vercel:** aislamiento de `MetaPixelService` en rutas con token (`disablePushState`, `NavigationStart`, strip `?token=`), `Referrer-Policy: no-referrer` en `/ticket`, `/transfer`, `/staff-invite`, `/thank-you`, `/gracias` y `/checkout/confirmation`, CSP acotada a `unpkg.com/leaflet@1.9.4/`, eliminación de `Function()` eval en `SupabaseService`, validación `MXN` en `paypal-webhook`, fechas CDMX en correos, desambiguación FK `event_staff` (`PGRST201`), eliminación de fallbacks hardcodeados en `api/event-og.js` y `api/sitemap.js`, `robots.txt` con `/transfer/` y actualización de runtime Angular a `^22.3.4` (6/6 builds y 23 suites / 111 tests en verde).

- [ ] **PayPal: cambiar de Sandbox a producción** *(después de correr la prueba E2E en Sandbox)*
  - En Supabase → Edge Functions → Secrets: cambiar `PAYPAL_MODE` a `live`.
  - Reemplazar `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` con credenciales Live de PayPal y actualizar el Client ID en el frontend.

- [x] **Webhook de PayPal (`PAYMENT.CAPTURE.*`) y tabla de reconciliación**
  - **Implementado y desplegado:** Migración 024 (`20250124000000_paypal_webhook_reconciliation.sql`) con tablas `paypal_payment_intents` y `paypal_webhook_events` + RPC `get_paypal_reconciliation_report`.
  - [x] **Paso 1 (SQL):** Ejecutado y sincronizado en Supabase.
  - [x] **Paso 2 (Edge Functions):** `create-paypal-order`, `create-order` y `paypal-webhook` desplegadas en Supabase.
  - **📌 Pasos en PayPal Dashboard:**
    - [x] **Sandbox (Completado 2026-12-30):** Webhook registrado y `PAYPAL_WEBHOOK_ID` configurado en Supabase Secrets; reconciliación y verificación criptográfica probadas E2E (incluyendo fix en `paypal-webhook` para registrar reembolsos autorizados desde Backoffice como `info` / `paypal_refund_webhook_confirmed` en lugar de falso positivo `critical`).
    - [ ] **Live (al pasar a producción):** Repetir el registro del URL `https://kevgwhiosnyemaftbjqs.supabase.co/functions/v1/paypal-webhook` (con los 5 eventos `CHECKOUT.ORDER.APPROVED` y `PAYMENT.CAPTURE.*`) en la App **Live** de PayPal Developer Dashboard y actualizar `PAYPAL_WEBHOOK_ID` en Supabase Secrets.

---

## 🟠 P1 — Alta Prioridad (Experiencia de usuario directa)

> Bugs o carencias que el usuario final percibe de inmediato.

- [x] **[M3] QR realmente escaneable por cámara + Descarga nativa `.png`**
  - **Completado:** Se integró la librería `qrcode` con nivel de corrección H y renderizado HD asíncrono en `ticket-detail`, `my-tickets` y `public-ticket`, más botón de descarga directa de imagen `.png` para móviles.

- [x] **Guest Checkout (Compra sin Cuenta) & Entrega de Boletos vía Resend**
  - **Estado:** ✅ Completado (Fases 1, 2, 3 y 4 completadas + desbloqueo de navegación a `/checkout` en `event-detail.component.ts`).

- [x] **[M5] Fix redirect a login al intentar comprar**
  - **Completado:** Se corrigió la URL en `event-detail.component.ts` y se permitió el paso directo a `/checkout` para invitados sin sesión.

- [x] **[M6] Buscador busca por nombre del artista**
  - **Completado:** Actualizado `search.service.ts` para buscar tanto por nombre de evento como por nombre de artista; creada migración SQL 008.

- [x] **[M4] Foto de perfil de Gmail en topbar (Admin, Store y Backoffice)**
  - **Completado:** Agregada señal `avatarUrl` en `AuthService` y actualizada la interfaz en `topbar.component.ts`, `navbar.component.ts` y `backoffice-topbar.component.ts`.

- [x] **[M8] Cupones por SKU + Fix visibilidad de eventos en tienda**
  - **Completado:** Migración SQL 011, selector dinámico en admin, cálculo por SKU en Edge Function y atomic order, y fix de filtros de fechas en tienda.

- [x] **[M9] Perfil de artista con biografía y galería multi-fotos**
  - **Completado:** Migración SQL 012 (`gallery_urls`), carga y gestión de múltiples fotos en Admin (`artist-form` y `artist-detail`), y visualización interactiva con lightbox en la tienda (`event-detail` y `search-results`).

- [x] **[M10] SEO Avanzado (`boletocoqueto.com`), JSON-LD `MusicEvent`, Sitemap XML, Copy de Conversión, 404 y Política de Privacidad / Garantía**
  - **Completado:** Servicio `SeoService` con canonicals dinámicos (`https://boletocoqueto.com`), directivas `noindex` en rutas transaccionales, limpieza de OpenGraph/Twitter Cards, inyección dinámica de `Schema.org/MusicEvent` JSON-LD en eventos, SEO dinámico en búsquedas/categorías, copy optimizado en Home/Footer, sección de Garantía del Comprador (`#garantia`), `sitemap.xml` y `robots.txt` actualizados a `boletocoqueto.com`.

- [x] **Fix contador de boletos (stepper layout)**
  - **Completado:** Se rediseñó el componente `ticket-selector.component.ts` en layout vertical apilado para evitar desbordes visuales en columnas angostas.

- [x] **Mapa interactivo del recinto sin API Key (`VenueMapComponent` con Leaflet / OpenStreetMap)**
  - **Completado:** `VenueMapComponent` utiliza Leaflet + OpenStreetMap cargado dinámicamente sin requerir `VITE_GOOGLE_MAPS_API_KEY`, incluyendo pin interactivo y enlace directo a "Cómo llegar" en Google Maps.

- [x] **Dirección física y geolocalización de eventos y sedes para búsqueda y navegación**
  - **Completado:** 
    - Migración SQL `20250125000000_add_event_address_and_maps.sql` agregando `address`, `latitude` y `longitude` a `events` y `address` a `venues` con índices y actualización de `search_published_events` para búsqueda sobre direcciones.
    - Modelos y DTOs en `@ticketflow/models`, `EventsService` y `VenuesService`.
    - Componente interactivo `event-address-picker.component.ts` integrado en el formulario de eventos (`event-form.component.ts`) con sincronización automática con la sede seleccionada, presets de ciudades (CDMX, GDL, MTY, etc.), geolocalización GPS y mapa Leaflet/OSM.
    - Campos de dirección y enlaces directos a Google Maps en `venue-form`, `venue-detail`, `venue-picker`, `event-detail` (Admin y Store) y `event-list`.

- [x] **Fix icono de marcador en Leaflet (`MapPickerComponent` & `VenueMapComponent`)**
  - **Completado:** Solución al bug de Leaflet que producía un error 404 al buscar `marker-icon.png` relativo a la raíz del sitio web:
    - Se implementó un pin vectorial personalizado SVG/CSS (`L.divIcon`) con la identidad de BoletoCoqueto (aubergine `#210B2C` / lavanda `#BC96E6`, borde blanco, sombra e ícono FontAwesome), sin dependencias HTTP a imágenes estáticas.
    - Se configuró `L.Icon.Default.mergeOptions` con CDN oficial de unpkg como fallback resiliente.
    - Corregido tanto en el selector interactivo de Admin (`MapPickerComponent`) como en el mapa de la tienda (`VenueMapComponent`).

- [x] **Rediseño Material Design 3 de la Store (Home, Detalle, Checkout unificado, Mis Boletos) — completado 2026-11-30**
  - **Completado:** Paleta aubergine `#210B2C` / lavanda `#BC96E6` / ámbar `#FFD166` con tipografía Quicksand aplicada en la Store.

- [x] **Aislamiento estricto del rol Portero (`doorman`) en Admin**
  - **Completado (2026-12-06):** Corregida condición de carrera en `AuthService.login()` + guards (`artistRoleGuard`, `doormanGuard`) para que los porteros accedan exclusivamente a Control de Acceso sin auto-asignarse rol `artist`.

- [x] **SEO & Marketing — Sprints 1 y 2 (`boletocoqueto.com`)**
  - **Completado (2026-12-06):** Meta Pixel `Purchase` corregido en MXN, JSON-LD/OG completos con `og-default.jpg`, atribución UTM persistente, mejoras CRO móvil/CWV, proxy serverless `/api/event-og` para WhatsApp/FB/X/Googlebot, `/sitemap.xml` dinámico (`/api/sitemap`) y landing B2B `/vender` (alias `/organizadores`) con calculadora interactiva en MXN y `FAQPage` JSON-LD.

- [x] **Inputs de fecha y hora en formato explícito `dd/MM/yyyy` + 24h (`HH:mm`)**
  - **Completado (2026-12-06):** Nuevo componente `<tf-date-time-input>` en `@ticketflow/shared-ui` con auto-formato, validación de calendario y calendario visual sincronizado; integrado en `event-form`, `coupon-form` y `filter-panel`.

- [x] **Fix bloqueo 403 en mapas OpenStreetMap (`tile.openstreetmap.org`)**
  - **Completado (2026-12-06):** URL oficial sin subdominios deprecados + `referrerPolicy: 'strict-origin-when-cross-origin'` en `venue-map.component.ts` y `map-picker.component.ts`.

- [x] **Prueba end-to-end de compra, correo QR y reembolso en PayPal Sandbox**
  - **Completado (2026-12-30):** Validado flujo completo en Sandbox: compra, pase público `/ticket/:id?token`, correo Resend con QR `BC2` descargable `.png`, validación `doors_open` y check-in en puerta, solicitud y aprobación de reembolso en Backoffice, reembolso real en PayPal + correo + restauración de stock, y reconciliación de webhook en `paypal_webhook_events` / `paypal_payment_intents`.

- [x] **Google Search Console: enviar `/sitemap.xml` y validar Rich Results / OG preview**
  - **Completado (2026-12-30):** Verificación de propiedad (`google922e3e48e2126969.html`) y `https://boletocoqueto.com/sitemap.xml` dinámico enviados en Search Console; Rich Results Test validado con 3 elementos válidos (`BreadcrumbList`, `MusicEvent` MXN y `Organization`) + `FAQPage` en `/vender`; vistas previas OG confirmadas en WhatsApp, Facebook Sharing Debugger y OpenGraph.xyz.

- [x] **Probar upload de archivos (Storage) en producción**
  - **Completado:** Verificada la subida y persistencia de archivos en los 3 buckets de Supabase Storage:
    - [x] `artist-photos` — foto de perfil del artista
    - [x] `event-flyers` — flyer del evento
    - [x] `venue-maps` — mapa del recinto

---

## 🟡 P2 — Media Prioridad (Mejoras de negocio importantes)

> No bloquean el uso, pero son necesarias para operación correcta del negocio.

- [x] **[M1] Limitar stock de boletos a la capacidad del Venue**
  - **Completado:** Formulario reactivo con validador dinámico de aforo máximo disponible y desglose visual en `ticket-type-form.component.ts`.

- [x] **[M2] Validar acceso solo desde apertura de puertas (`doors_open`)**
  - **Completado:** Creada migración SQL 007 (`validate_doors_open`) y adaptado `access-control.service` y `access-control.component` con estado `doors_not_open`.

- [x] **Verificar `Failed to fetch` en Admin desplegado**
  - **Completado (2026-12-06):** Admin desplegado en `admin.boletocoqueto.com` verificado y operativo sin errores `Failed to fetch`.

- [x] **Migrar Admin App y Backoffice a tokens Material Design 3 / BoletoCoqueto**
  - **Completado (2026-12-06):** Admin App (mocks eliminados, 14 vistas secundarias + super-admin unificadas) y Backoffice App (11 vistas migradas a tokens `light-*`/`dark-*`) completamente alineados con la paleta aubergine `#210B2C` / lavanda `#BC96E6` / ámbar `#FFD166` y Quicksand. Store también unificada (checkout 2 pasos restaurado en MXN, QR `TICKETFLOW-AUTH-*` + `bg-qr-surface`, `PASSWORD_RECOVERY` y 10 vistas secundarias).

- [x] **Actualizar plantillas de email Resend al sistema visual BoletoCoqueto M3**
  - **Completado (2026-12-06):** Las 4 Edge Functions de correo (`send-ticket-email`, `send-staff-invite`, `notify-waitlist`, `process-refund`) están unificadas a la paleta dark charcoal `#151315`/`#211F21`, cabecera `#210B2C`, lavanda `#DCBCE7`, CTA `#FFD166`/`#261A00`, Quicksand + JetBrains Mono, URLs oficiales `boletocoqueto.com`/`admin.boletocoqueto.com` y desplegadas en Supabase.

- [x] **Google OAuth y Supabase Auth URL Configuration para `boletocoqueto.com`**
  - **Completado:** 
    - **Supabase Dashboard (`Authentication → URL Configuration`):** Site URL establecido en `https://boletocoqueto.com` y Redirect URLs configuradas (`https://boletocoqueto.com/**`, `https://www.boletocoqueto.com/**`, conservando URLs de Vercel).
    - **Google Cloud Console (`APIs & Services → Credentials → OAuth 2.0 Client ID`):** JavaScript origins y Authorized redirect URIs (`https://kevgwhiosnyemaftbjqs.supabase.co/auth/v1/callback`) actualizados, con dominios autorizados `boletocoqueto.com` y `supabase.co` en OAuth Consent Screen en modo "In production".

---

## 🔵 P3 — Mejoras Planificadas & Módulos Avanzados

> Features estratégicas para la escalabilidad, administración central y operación financiera de la plataforma.

- [x] **[M7] Rol "Control de Admisión" (doorman)**
  - **Completado:** Implementadas migraciones SQL 009, 010 y 023 (`accept_staff_invitation`), guards de navegación (`doormanGuard`, `artistRoleGuard`), componentes `EventStaffComponent` y `AcceptInviteComponent`, servicio `EventStaffService`, filtrado de menú en `SidebarComponent`, modo doorman en `AccessControlComponent`, tipos en `@ticketflow/models` y Edge Function `send-staff-invite`.

- [x] **1. Módulo de Super-Admin Central y App Backoffice Independiente**
  - **Completado:** Migración SQL 013 y 017 con RPCs `get_all_users_with_roles`, `admin_set_user_role`, `admin_toggle_venue_verification` y `get_global_platform_metrics`. App dedicada `apps/backoffice` con `ToastContainerComponent`, selector de Modo Oscuro/Claro, modales M3 de confirmación para roles y reembolsos con `admin_notes`.

- [x] **2. Gestión de Solicitudes de Reembolso (Post-Venta)**
  - **Completado:** Migraciones SQL 014 y 023 + Edge Function `process-refund` con PayPal Refund API y notificación Resend. Flujo del cliente en tienda (`my-tickets`, `ticket-detail`, `public-ticket`) y aprobación exclusiva por Super-Admin en Backoffice/Admin.

- [x] **3. Waitlist / Lista de Espera para Eventos Agotados + Envío de Correos Resend (`notify-waitlist`)**
  - **Completado:** Migración SQL 015 con tabla `waitlist` (cola FIFO, RLS y RPCs `join_event_waitlist`, `get_event_waitlist`, `notify_event_waitlist` y `get_my_waitlist`) + Edge Function `notify-waitlist` que procesa el lote FIFO y envía correos prioritarios en batch vía Resend (`https://api.resend.com/emails/batch`) con flyer del evento y botón directo a `/events/:eventId`. Modal y tabla en `event-waitlist.component.ts` actualizados a Modo Oscuro/Claro M3 con `ToastService`.

- [x] **4. Facturación y Control de Pagos a Artistas (Payouts & Liquidaciones)**
  - **Completado:** Migraciones 016 y 020 con retención del 20% de comisión, configuración de CLABE/RFC y registro de liquidaciones.

- [x] **[M15] Meta Pixel por Artista**
  - **Completado:** Migración SQL 019 (`meta_pixel_id`), `MetaPixelService` dinámico en Store para disparar `ViewContent`, `InitiateCheckout` y `Purchase`, y sección "Marketing Digital" en el perfil de artista en Admin.

- [x] **[UX-1 a UX-12] Suite Completa de Mejoras de Experiencia de Usuario y M3 Dark/Light Mode**
  - **Completado:** Skeletons animadas (`tf-skeleton`), sistema global de notificaciones Toast (`tf-toast-container`) en las 3 apps, animación de confetti Canvas y enlace a boleto de invitado en Thank You page, timer con advertencias de expiración en checkout, barra de compartir en redes sociales, drawer slide-over de filtros en móvil, Modo Oscuro/Claro M3 homologado en `store`, `admin` (`finances`, `refund-list`, `access-control`, `event-waitlist`) y `backoffice`, aviso de compatibilidad `BarcodeDetector` en escáner QR, descarga nativa de QR en `.png`, gráfica SVG interactiva de ventas y transiciones de navegación fluidas (`withViewTransitions`).

- [x] **[M16] Ofertas 2x1 desde el portal Admin**
  - **Completado:** Nuevo tipo de cupón `bogo` (Oferta 2x1): por cada 2 boletos del mismo tipo, 1 gratis; respeta restricción por SKU.
  - Migración `20250126000000_coupon_bogo_2x1.sql` (enum + `calculate_checkout_quote`) aplicada en Supabase.
  - Edge Function `apply-coupon` desplegada en Supabase Edge Functions.
  - Formulario y listado de cupones actualizados en portal Admin.

- [x] **5. Panel de Auditoría de Seguridad en Backoffice (`/security`)**
  - **Completado (2026-12-06):** Nueva vista `SecurityAuditComponent` en `apps/backoffice` con KPIs por severidad, filtros por severidad/búsqueda/rango de fechas `dd/MM/yyyy`, ejecución manual de `check_security_anomalies()`, auto-refresh 30s, inspector JSON expandible, exportación CSV segura y suite Jest (`backoffice:test`).

- [x] **Programar job `pg_cron` para `check_security_anomalies()` cada 5 minutos** *(migración `20250137000000_schedule_security_anomalies_cron.sql` aplicada en Supabase)*

---

## ⚪ P4 — Roadmap Futuro

> Ideas y mejoras para versiones posteriores. Cuatro features clave ya fueron implementadas en código durante la sesión del 6 de diciembre de 2026.

> **✅ Estado de migraciones SQL (Supabase):** Las migraciones **027** a **037** ya están aplicadas en producción junto con las 9 Edge Functions.

- [ ] Integración automatizada con PayPal Payouts API para dispersión masiva de pagos a artistas
- [ ] PWA / Capacitor para app móvil nativa para iOS y Android
- [ ] Seat map con selección de asiento individual y zonas interactivas
- [x] Series / eventos recurrentes (un template → múltiples fechas) — **Completado y en producción:** `20250128000000_event_lineup_and_series.sql`, `createRecurringEvents`
- [x] Transferencia segura de boletos entre usuarios — **Completado y en producción:** `20250127000000_ticket_transfers.sql`, `/transfer/:token`, `my-tickets` (con rotación de QR firmado `BC2`)
- [ ] Login social adicional: Apple, Facebook (via Supabase OAuth providers)
- [ ] Soporte multi-moneda (USD, EUR, etc.)
- [ ] Notificaciones push para recordatorios de eventos
- [x] Múltiples artistas por evento (co-headlining y line-up por horarios) — **Completado y en producción:** `20250128000000_event_lineup_and_series.sql` (`event_lineup`)
- [x] Modo offline (PWA + caché local SHA-256) para el Control de Acceso — **Completado y en producción:** `20250129000000_offline_access_doorman_rpc.sql`, `offline-access-cache.service.ts`, `manifest.webmanifest`

---

## 📊 Métricas del proyecto

| Categoría | Total | Completado | Pendiente |
|-----------|-------|-----------|-----------|
| P0 — Blockers, Seguridad & Producción | 11 | 10 | 1 (PayPal Live + Webhook Live al salir a venta) |
| P1 — Alta prioridad, SEO & UX | 20 | 20 | 0 |
| P2 — Media prioridad | 6 | 6 | 0 |
| P3 — Super Admin, Backoffice & Auditoría | 10 | 10 | 0 |
| P4 — Roadmap | 10 | 4 | 6 |
| **Total** | **57** | **50** | **7** |

---

## ✅ Completado (historial)

- [x] Monorepo Nx 23 + Angular 22 + TailwindCSS configurado (3 apps: `store`, `admin`, `backoffice`) y suite de tests Jest (`shared-ui`, `store`, `admin`, `backoffice`)
- [x] Schema completo de base de datos (32 migraciones aplicadas en Supabase)
- [x] Endurecimiento integral de seguridad (`SEC-01`–`SEC-15`), QR firmado `BC2`, `security_audit_logs`, alertas por correo vía `pg_net` → `security-alert` y Panel de Auditoría de Seguridad (`/security`) en Backoffice
- [x] SEO & Marketing Sprints 1 y 2: Meta Pixel MXN, JSON-LD/OG completos, proxy serverless `/api/event-og`, `/sitemap.xml` dinámico (`/api/sitemap`) y landing B2B `/vender`
- [x] Inputs de fecha y hora estandarizados en formato `dd/MM/yyyy` + 24h (`<tf-date-time-input>`) y mapas OSM oficiales sin bloqueo 403
- [x] 9 Edge Functions desplegadas (`create-paypal-order`, `create-order`, `apply-coupon`, `send-ticket-email`, `send-staff-invite`, `process-refund`, `notify-waitlist`, `paypal-webhook`, `security-alert`)
- [x] Auth con Google OAuth (Admin + Store)
- [x] Configuración de URLs de redirección y Google OAuth para el dominio oficial `boletocoqueto.com`
- [x] Verificación de upload y persistencia en los 3 buckets de Supabase Storage (`artist-photos`, `event-flyers`, `venue-maps`)
- [x] CRUD completo de Venues con dirección física y mapa interactivo
- [x] CRUD completo de Artist Profile con foto, galería multi-fotos y Meta Pixel
- [x] CRUD completo de Events con dirección física, geolocalización, sincronización de sede y publicación
- [x] Corrección visual de Leaflet: pin personalizado vectorial `L.divIcon` aubergine/lavanda BoletoCoqueto y fallback CDN
- [x] CRUD completo de Ticket Types con comisiones y límite de aforo por Venue
- [x] CRUD completo de Cupones (cortesía, porcentaje, fijo y por SKU)
- [x] Dashboard Admin con métricas en vivo y gráfica SVG
- [x] Sistema de reserva de boletos (locks de 15 min + `pg_cron`) para usuarios e invitados
- [x] Checkout endurecido con cotización en servidor (`calculate_checkout_quote`) y PayPal SDK
- [x] Confirmación de orden, "Mis Boletos", Pase Público para Invitados (`/ticket/:id?token=...`) y descarga `.png` de QR
- [x] Control de Acceso con `BarcodeDetector` (cámara) + Rol Doorman (`accept_staff_invitation`)
- [x] Reembolsos reales con PayPal Captures Refund API (`process-refund`) + notificación Resend
- [x] Homologación de Modo Oscuro/Claro M3 y `ToastService` en `store`, `admin` y `backoffice`
- [x] Dominio oficial verificado en Resend y Secrets configurados en Supabase (incluidos `SECURITY_ALERT_EMAIL` y `SECURITY_WEBHOOK_SECRET`)
- [x] Las 3 aplicaciones (`store`, `admin`, `backoffice`) desplegadas en Vercel

