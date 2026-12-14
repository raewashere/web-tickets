// supabase/functions/security-alert/index.ts
// Edge Function: Real-time early-warning security alert dispatcher.
//
// Designed to be triggered by a Supabase Database Webhook on INSERT into
// `public.security_audit_logs` (or invoked directly by internal Edge Functions).
//
// Authorization (fail-closed):
//   - `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`, OR
//   - `x-webhook-secret: <SECURITY_WEBHOOK_SECRET>`
//
// Behavior:
//   - Filters strictly for `severity IN ('high', 'critical')`.
//   - Sends a structured BoletoCoqueto-themed HTML alert email via Resend to
//     `SECURITY_ALERT_EMAIL` (defaults to `soporte@boletocoqueto.com`).
//   - Escapes every dynamic field with `escapeHtml()` and sanitizes subject lines.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  escapeHtml,
  getCorsHeaders,
  sanitizeSubject,
  timingSafeEqual,
} from '../_shared/security.ts';
import {
  addContext,
  createRequestContext,
  logError,
  logWarn,
  parseJsonBody,
  resilientFetch,
  toErrorResponse,
} from '../_shared/resilience.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

// Rule 11: Rate-based alerting & cooldown deduplication constants
const ALERT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes per (event_type, source, actor_ip)
const HIGH_RATE_WINDOW_MS = 5 * 60 * 1000; // 5-minute sliding window for 'high' severity
const HIGH_RATE_THRESHOLD = 3; // Alert on >= 3 matching 'high' events in 5 minutes

// Per-isolate cooldown tracker: key -> last alert sent timestamp (ms)
const alertCooldownMap = new Map<string, number>();

function pruneCooldownMap(now: number): void {
  if (alertCooldownMap.size <= 500) return;
  for (const [k, ts] of alertCooldownMap.entries()) {
    if (now - ts >= ALERT_COOLDOWN_MS) {
      alertCooldownMap.delete(k);
    }
  }
}

interface SecurityAuditRecord {
  id?: string;
  severity?: string;
  event_type?: string;
  source?: string | null;
  actor_user_id?: string | null;
  actor_id?: string | null;
  user_id?: string | null;
  actor_ip?: string | null;
  ip_address?: string | null;
  target_table?: string | null;
  target_id?: string | null;
  metadata?: Record<string, unknown> | null;
  details?: Record<string, unknown> | null;
  created_at?: string | null;
}

interface DatabaseWebhookPayload {
  type?: string;
  table?: string;
  schema?: string;
  record?: SecurityAuditRecord;
  old_record?: SecurityAuditRecord | null;
}

function buildSecurityAlertHtml(params: {
  id: string;
  severity: 'high' | 'critical';
  eventType: string;
  source: string;
  target: string;
  actorId: string;
  ipAddress: string;
  createdAt: string;
  metadataJson: string;
  rateSummary?: string | null;
}): string {
  const isCritical = params.severity === 'critical';
  const badgeBg = isCritical ? '#93000A' : '#543E00';
  const badgeColor = isCritical ? '#FFDAD6' : '#FFE09E';
  const badgeBorder = isCritical
    ? 'rgba(255, 180, 171, 0.45)'
    : 'rgba(255, 209, 102, 0.45)';
  const badgeLabel = isCritical ? 'SEVERIDAD CRÍTICA' : 'SEVERIDAD ALTA';

  const safeId = escapeHtml(params.id);
  const safeEventType = escapeHtml(params.eventType);
  const safeSeverity = escapeHtml(params.severity.toUpperCase());
  const safeSource = escapeHtml(params.source);
  const safeTarget = escapeHtml(params.target);
  const safeActorId = escapeHtml(params.actorId);
  const safeIpAddress = escapeHtml(params.ipAddress);
  const safeCreatedAt = escapeHtml(params.createdAt);
  const safeMetadata = escapeHtml(params.metadataJson);
  const safeRateSummary = params.rateSummary ? escapeHtml(params.rateSummary) : null;

  return `
    <!DOCTYPE html>
    <html lang="es-MX">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Alerta de Seguridad [${safeSeverity}] — BoletoCoqueto</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet">
    </head>
    <body style="margin: 0; padding: 0; background-color: #151315; font-family: 'Quicksand', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #E7E1E6;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #151315; padding: 36px 14px;">
        <tr>
          <td align="center">
            <table width="620" cellpadding="0" cellspacing="0" style="max-width: 620px; width: 100%; background-color: #211F21; border-radius: 16px; overflow: hidden; border: 1px solid #4B454C;">
              <!-- Header -->
              <tr>
                <td style="background-color: #210B2C; padding: 28px; text-align: center; border-bottom: 1px solid #4B454C;">
                  <div style="font-size: 20px; font-weight: 700; letter-spacing: -0.3px; color: #F7EDF9; margin-bottom: 14px;">
                    Boleto<span style="color: #FFD166;">Coqueto</span> · Security SOC
                  </div>
                  <span style="display: inline-block; background-color: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 5px 14px; border-radius: 999px; margin-bottom: 12px;">
                    ${badgeLabel}
                  </span>
                  <h1 style="margin: 0; font-size: 21px; font-weight: 700; color: #F7EDF9; line-height: 1.3;">
                    Evento de seguridad detectado
                  </h1>
                  <p style="margin: 8px 0 0 0; font-size: 13px; color: #DCBCE7; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">
                    ${safeEventType}
                  </p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="padding: 26px 28px;">
                  <p style="font-size: 14px; color: #CEC4CE; line-height: 1.6; margin: 0 0 18px 0;">
                    Se registró un evento de seguridad con severidad <strong style="color: ${badgeColor};">${safeSeverity}</strong> en <code style="font-family: 'JetBrains Mono', ui-monospace, monospace; color: #FFD166;">public.security_audit_logs</code> que requiere revisión inmediata.
                  </p>

                  <!-- Structured details table -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #1C1A1C; border-radius: 12px; border: 1px solid #4B454C; margin-bottom: 20px; overflow: hidden;">
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98; width: 34%;">ID de Evento</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace; word-break: break-all;">${safeId}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98;">Tipo de Evento</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #FFD166; font-family: 'JetBrains Mono', ui-monospace, monospace; font-weight: 600;">${safeEventType}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98;">Origen</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace;">${safeSource}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98;">Objetivo</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace; word-break: break-all;">${safeTarget}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98;">Actor / User ID</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace; word-break: break-all;">${safeActorId}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #978E98;">IP de Origen</td>
                      <td style="padding: 10px 16px; border-bottom: 1px solid #4B454C; font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace;">${safeIpAddress}</td>
                    </tr>
                    <tr>
                      <td style="padding: 10px 16px; ${safeRateSummary ? 'border-bottom: 1px solid #4B454C; ' : ''}font-size: 12px; color: #978E98;">Marca de Tiempo</td>
                      <td style="padding: 10px 16px; ${safeRateSummary ? 'border-bottom: 1px solid #4B454C; ' : ''}font-size: 12px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, monospace;">${safeCreatedAt}</td>
                    </tr>${
                      safeRateSummary
                        ? `
                    <tr>
                      <td style="padding: 10px 16px; font-size: 12px; color: #978E98;">Tasa Detectada</td>
                      <td style="padding: 10px 16px; font-size: 12px; color: #FFD166; font-family: 'JetBrains Mono', ui-monospace, monospace; font-weight: 600;">${safeRateSummary}</td>
                    </tr>`
                        : ''
                    }
                  </table>

                  <!-- Metadata JSON -->
                  <h2 style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.4px; color: #DCBCE7; margin: 0 0 8px 0;">
                    Metadatos del incidente
                  </h2>
                  <pre style="margin: 0; padding: 14px 16px; background-color: #151315; border: 1px solid #4B454C; border-radius: 10px; color: #E7E1E6; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; overflow-x: auto;">${safeMetadata}</pre>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color: #1C1A1C; padding: 16px 28px; text-align: center; border-top: 1px solid #4B454C;">
                  <p style="margin: 0; font-size: 11px; color: #978E98; line-height: 1.6;">
                    © 2026 BoletoCoqueto · Sistema de Alerta Temprana de Seguridad · No responder a este correo.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
}

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'security-alert');
  const corsHeaders = getCorsHeaders(req, 'x-webhook-secret');

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let responseHeaders = corsHeaders;

  const jsonResponse = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        ...responseHeaders,
        'Content-Type': 'application/json',
        'X-Request-Id': ctx.requestId,
      },
    });

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'security-alert',
      maxRequests: 60,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // 1. Fail-closed authorization: require service_role Bearer OR valid x-webhook-secret
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    const webhookSecret = (Deno.env.get('SECURITY_WEBHOOK_SECRET') ?? '').trim();

    const authHeader = req.headers.get('Authorization') ?? '';
    const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    const incomingWebhookSecret = (req.headers.get('x-webhook-secret') ?? '').trim();

    const isServiceRole =
      serviceRoleKey.length > 0 &&
      bearerToken.length > 0 &&
      timingSafeEqual(bearerToken, serviceRoleKey);

    const hasValidWebhookSecret =
      webhookSecret.length > 0 &&
      incomingWebhookSecret.length > 0 &&
      timingSafeEqual(incomingWebhookSecret, webhookSecret);

    if (!isServiceRole && !hasValidWebhookSecret) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    // 2. Parse Supabase Database Webhook payload (or direct security record)
    const body = await parseJsonBody<DatabaseWebhookPayload & SecurityAuditRecord>(req);
    const record: SecurityAuditRecord | undefined =
      body && typeof body === 'object' && 'record' in body && body.record
        ? body.record
        : body;

    if (!record || typeof record !== 'object' || !record.severity) {
      return jsonResponse({ error: 'Invalid security alert payload.' }, 400);
    }

    // 3. Filter strictly for severity IN ('high', 'critical')
    const normalizedSeverity = String(record.severity).trim().toLowerCase();
    if (normalizedSeverity !== 'high' && normalizedSeverity !== 'critical') {
      return jsonResponse({
        success: true,
        skipped: true,
        reason: `Severity "${normalizedSeverity}" is below alert threshold (high/critical).`,
      });
    }

    const severity = normalizedSeverity as 'high' | 'critical';
    const metadataObj = record.metadata ?? record.details ?? {};
    const metaSource =
      typeof (metadataObj as Record<string, unknown>)?.source === 'string'
        ? String((metadataObj as Record<string, unknown>).source)
        : null;
    const eventId = String(record.id ?? 'N/A');
    const eventType = String(record.event_type ?? 'security_event');
    const source = String(record.source ?? metaSource ?? 'supabase');
    const targetParts = [record.target_table, record.target_id].filter(Boolean);
    const target = targetParts.length > 0 ? targetParts.join(' / ') : 'N/A';
    const actorId = String(
      record.actor_user_id ?? record.actor_id ?? record.user_id ?? 'Anónimo / Sistema',
    );
    const rawActorIp = (record.actor_ip ?? record.ip_address ?? null)
      ? String(record.actor_ip ?? record.ip_address).trim()
      : null;
    const ipAddress = rawActorIp || 'No registrada';

    addContext(ctx, {
      securityEventId: eventId,
      severity,
      eventType,
      source,
      actorIp: rawActorIp,
    });

    // 3b. Rule 11: Sliding-window rate-based alerting & cooldown deduplication
    const now = Date.now();
    pruneCooldownMap(now);
    const cooldownKey = `${eventType}|${source}|${rawActorIp ?? 'none'}`;
    const lastAlertAt = alertCooldownMap.get(cooldownKey);
    if (lastAlertAt !== undefined && now - lastAlertAt < ALERT_COOLDOWN_MS) {
      const remainingSec = Math.ceil((ALERT_COOLDOWN_MS - (now - lastAlertAt)) / 1000);
      logWarn(ctx, 'Security alert suppressed by cooldown deduplication', {
        cooldownKey,
        remainingSec,
      });
      return jsonResponse({
        success: true,
        skipped: true,
        reason: 'cooldown_active',
        severity,
        eventType,
        retryAfterSec: remainingSec,
      });
    }

    let rateCount: number | null = null;
    let rateSummary: string | null = null;

    if (severity === 'high') {
      const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
      if (supabaseUrl && serviceRoleKey) {
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
        const windowStartIso = new Date(now - HIGH_RATE_WINDOW_MS).toISOString();

        let rateQuery = supabaseAdmin
          .from('security_audit_logs')
          .select('id', { count: 'exact', head: true })
          .eq('event_type', eventType)
          .gte('created_at', windowStartIso);

        rateQuery = rawActorIp
          ? rateQuery.eq('actor_ip', rawActorIp)
          : rateQuery.is('actor_ip', null);

        const { count, error: countErr } = await rateQuery;
        if (countErr) {
          logWarn(ctx, 'Failed to query security_audit_logs rate window; defaulting to alert', {
            dbCode: countErr.code,
            dbMessage: countErr.message,
          });
        } else {
          rateCount = count ?? 0;
          if (rateCount < HIGH_RATE_THRESHOLD) {
            return jsonResponse({
              success: true,
              skipped: true,
              reason: 'rate_below_threshold',
              severity,
              eventType,
              recentCount: rateCount,
              threshold: HIGH_RATE_THRESHOLD,
              windowMinutes: 5,
            });
          }
          rateSummary = `${rateCount} eventos en los últimos 5 min (umbral: ${HIGH_RATE_THRESHOLD})`;
        }
      } else {
        logWarn(ctx, 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY unavailable for high-severity rate check');
      }
    }

    const createdAt = record.created_at
      ? `${new Date(record.created_at).toLocaleString('es-MX', {
          dateStyle: 'medium',
          timeStyle: 'medium',
        })} (${record.created_at})`
      : new Date().toISOString();
    let metadataJson = '{}';
    try {
      metadataJson = JSON.stringify(metadataObj, null, 2);
    } catch {
      metadataJson = String(metadataObj);
    }

    const htmlEmail = buildSecurityAlertHtml({
      id: eventId,
      severity,
      eventType,
      source,
      target,
      actorId,
      ipAddress,
      createdAt,
      metadataJson,
      rateSummary,
    });

    const rawAlertEmails =
      Deno.env.get('SECURITY_ALERT_EMAIL') || 'soporte@boletocoqueto.com';
    const recipients = rawAlertEmails
      .split(',')
      .map((e) => e.trim())
      .filter((e) => e.length > 0);
    const toList = recipients.length > 0 ? recipients : ['soporte@boletocoqueto.com'];

    const severityTag = severity === 'critical' ? 'CRÍTICA' : 'ALTA';
    const rateSubjectSuffix = rateCount !== null ? ` (${rateCount}x / 5m)` : '';
    const subject = sanitizeSubject(
      `🚨 [${severityTag}] Alerta de Seguridad BoletoCoqueto — ${eventType}${rateSubjectSuffix}`,
    );

    // 4. Dispatch email via Resend with resilientFetch (timeout + circuit breaker)
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    let emailStatus: 'sent' | 'simulated' | 'failed' = 'simulated';

    if (resendApiKey) {
      const fromEmail =
        Deno.env.get('RESEND_FROM_EMAIL') ||
        Deno.env.get('EMAIL_FROM') ||
        'BoletoCoqueto Seguridad <onboarding@resend.dev>';

      try {
        const resendRes = await resilientFetch(
          'https://api.resend.com/emails',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromEmail,
              to: toList,
              subject,
              html: htmlEmail,
            }),
          },
          {
            service: 'resend',
            timeoutMs: 10_000,
            maxRetries: 0,
            retryable: false,
            ctx,
          },
        );

        if (resendRes.ok) {
          emailStatus = 'sent';
          alertCooldownMap.set(cooldownKey, now);
        } else {
          const errText = await resendRes.text().catch(() => '');
          logError(ctx, 'Resend security-alert email error', undefined, {
            status: resendRes.status,
            detail: errText.slice(0, 300),
          });
          emailStatus = 'failed';
        }
      } catch (resendErr) {
        logError(ctx, 'Resend security-alert request failed', resendErr);
        emailStatus = 'failed';
      }
    } else {
      alertCooldownMap.set(cooldownKey, now);
      console.log(
        `[security-alert:simulated] Alert (${severity.toUpperCase()} / ${eventType}${rateSubjectSuffix}) to ${toList.length} recipient(s).`,
      );
    }

    return jsonResponse(
      {
        success: emailStatus !== 'failed',
        severity,
        eventType,
        ...(rateCount !== null ? { recentCount: rateCount } : {}),
        recipients: toList,
        status: emailStatus,
      },
      emailStatus === 'failed' ? 502 : 200,
    );
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders, 'Internal security alert error');
  }
});
