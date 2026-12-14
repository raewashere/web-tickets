# 13 — Manejo de Errores, Resiliencia y Postmortems

Este documento define el estándar oficial de manejo de errores de **BoletoCoqueto / TicketFlow** basado en las 12 reglas de resiliencia, los módulos compartidos implementados y la plantilla de postmortem sin culpas para atacar causas raíz en lugar de síntomas.

---

## 1. Las 12 Reglas y su Implementación en el Repositorio

| # | Regla | Implementación | Archivos clave |
|---|---|---|---|
| 1 | **Never Swallow** | Todos los `{ error }` de Supabase y promesas (`Promise.allSettled`, `functions.invoke`, `video.play()`) se inspeccionan y registran; eliminados `catch {}` silenciosos. | `supabase/functions/*`, `data-access/src/lib/auth.service.ts`, `store/src/app/features/checkout/checkout.service.ts` |
| 2 | **Fail Fast** | Validación temprana de variables de entorno (`requireEnv`, `getPayPalConfig`), JSON (`parseJsonBody`), UUIDs/emails y sanitización de filtros PostgREST antes de adquirir locks o ejecutar lógica. | `supabase/functions/_shared/resilience.ts`, `store/src/app/features/search/search.service.ts`, guards en `store`/`admin`/`backoffice` |
| 3 | **Add Context** | `requestId` (correlación `X-Request-Id`), `fn`, `elapsedMs`, `userId`, `orderId`, `eventId`, `sessionId` en logs JSON estructurados. | `createRequestContext`, `addContext`, `logError`, `reportError` |
| 4 | **Retry Safely** | Reintentos con exponential backoff + jitter únicamente en fallos transitorios (408/429/5xx/red) y en llamadas idempotentes (GET o POST con `PayPal-Request-Id` generado una sola vez). Límite de 5 intentos en cola offline (`MAX_SYNC_ATTEMPTS`). | `resilientFetch` (backend y frontend), `offline-access-cache.service.ts` |
| 5 | **Timeouts** | `AbortController` + `timeoutMs` en cada `fetch()` (Edge Functions, Vercel API, Store checkout) y en scripts externos (Google Maps, PayPal SDK, Leaflet) y `waitForAuthReady`. | `resilientFetch`, `google-maps-loader.service.ts`, `payment.component.ts`, `venue-map.component.ts`, `map-picker.component.ts` |
| 6 | **User vs Log** | Respuestas HTTP y UI en español amigable (`toErrorResponse`, `toUserMessage`); stack traces, errores de Postgres y cuerpos de PayPal/Resend solo en logs internos. | `toErrorResponse`, `toUserMessage`, `httpResponseToAppError` |
| 7 | **No Secrets in Errors** | Redacción recursiva de claves sensibles (`password`, `secret`, `token`, `authorization`, `apikey`, `signature`), Bearer tokens, JWTs y parámetros `?token=` en URLs. Eliminado el log del `inviteUrl` con token en `send-staff-invite`. | `redactSecrets`, `redactSensitive`, `send-staff-invite/index.ts` |
| 8 | **Typed Errors** | Jerarquía `AppError` (`ValidationError`, `AuthError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `TimeoutError`, `NetworkError`, `UpstreamError`, `CircuitOpenError`, `ConfigError`). En control de acceso se distingue `auth_error` y `network_error` de `not_found`. | `_shared/resilience.ts`, `data-access/src/lib/errors/app-errors.ts`, `access-control.service.ts` |
| 9 | **Circuit Breakers** | `CircuitBreaker` por servicio (`CLOSED` → `OPEN` → `HALF_OPEN`) para PayPal, Resend, Edge Functions, PayPal SDK y auto-refresh del panel de auditoría de seguridad. | `getCircuitBreaker`, `resilientFetch`, `payment.component.ts`, `security-audit.component.ts` |
| 10 | **Clean Up** | Limpieza garantizada en `finally` (timers de `AbortController`, `releaseLock()` en `process-refund`, stream `zlibDeflate` en `send-ticket-email`) y `ngOnDestroy` / `DestroyRef` (cámara `MediaStream`, suscripción `queryParams`, `onAuthStateChange`, timers). | `process-refund/index.ts`, `send-ticket-email/index.ts`, `auth.service.ts`, `access-control.component.ts`, `search-results.component.ts`, `thank-you.component.ts`, `venue-picker.component.ts` |
| 11 | **Alert on Rates** | Ventana deslizante y cooldown en `security-alert` (evita tormentas de correos ante floods) y `GlobalErrorHandler` con `ErrorRateTracker` registrado en `store`, `admin` y `backoffice`. | `security-alert/index.ts`, `global-error-handler.ts`, `app.config.ts` (3 apps) |
| 12 | **Postmortems** | Consolidación de helpers duplicados de PayPal en `_shared/paypal.ts` y este proceso de postmortem sin culpas para erradicar causas raíz. | `_shared/paypal.ts`, `docs/13-error-handling-and-postmortems.md` |

---

## 2. Umbrales de Alerta (Alert on Rates)

- **Backend (`security-alert`)**:
  - `critical`: alerta inmediata con **cooldown de 15 minutos** por `(event_type, source, actor_ip)` para evitar tormentas de correo.
  - `high`: alerta solo cuando se alcanzan **>= 3 eventos en una ventana de 5 minutos** para la misma tupla `(event_type, actor_ip)`, respetando cooldown.
  - `warn` / `info`: registrados en `security_audit_logs` sin disparar correo.
- **Frontend (`GlobalErrorHandler` / `ErrorRateTracker`)**:
  - Ventana deslizante de **60 segundos**, umbral de **5 errores no controlados**, cooldown de **5 minutos** entre alertas de tasa.

---

## 3. Plantilla de Postmortem (Fix the Cause, Not the Symptom)

Usa esta plantilla ante cualquier incidente P0/P1 (pagos, webhooks, pérdida de disponibilidad, brechas de seguridad o bugs recurrentes).

```markdown
# Postmortem: [Título corto del incidente]

- **Fecha del incidente:** YYYY-MM-DD HH:MM - HH:MM (UTC-6)
- **Severidad:** P0 / P1 / P2
- **Servicios afectados:** [ej. create-order, paypal-webhook, store]
- **Autor(es):** [Nombre]
- **Estado:** Borrador | Revisado | Acciones completadas

## 1. Resumen Ejecutivo
Descripción de 2-3 líneas de qué pasó, a cuántos usuarios afectó y cuánto duró.

## 2. Impacto
- Órdenes / usuarios afectados:
- Request IDs de muestra (`X-Request-Id`):
- Pérdida económica o reembolsos manuales requeridos:

## 3. Línea de Tiempo (UTC-6)
- `HH:MM` — Primer síntoma / alerta disparada (tasa de error).
- `HH:MM` — Diagnóstico inicial.
- `HH:MM` — Mitigación aplicada.
- `HH:MM` — Servicio recuperado y verificado.

## 4. Análisis de Causa Raíz (5 Whys)
1. **¿Por qué falló?** ...
2. **¿Por qué ocurrió eso?** ...
3. **¿Por qué no se detectó/previno?** ...
4. **¿Por qué existía esa condición?** ...
5. **Causa raíz real:** (Evitar parches como `setTimeout`, reintentos infinitos o `catch {}`).

## 5. Qué salió bien / Qué podemos mejorar
- **Salió bien:** ...
- **A mejorar:** ...

## 6. Plan de Acción (Causa raíz, dueño y fecha)
| Tipo | Acción concreta | Responsable | Fecha límite | Ticket/PR |
|---|---|---|---|---|
| Prevención | Ej. Agregar constraint único en DB | @dev | YYYY-MM-DD | #123 |
| Detección | Ej. Agregar test de regresión / alerta de tasa | @dev | YYYY-MM-DD | #124 |
| Mitigación | Ej. Documentar runbook de reconciliación | @ops | YYYY-MM-DD | #125 |
```
