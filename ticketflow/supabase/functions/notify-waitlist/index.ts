// supabase/functions/notify-waitlist/index.ts
// Edge Function: Marks top N FIFO waitlist subscribers as 'notified' via RPC
// and dispatches priority ticket availability emails through Resend.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  escapeHtml,
  getCorsHeaders,
  sanitizeHttpsUrl,
  sanitizeSubject,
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
import { requireSupabaseEnv } from '../_shared/paypal.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

interface NotifyWaitlistPayload {
  eventId: string;
  ticketTypeId?: string | null;
  limit?: number;
}

interface NotifiedRow {
  id: string;
  email: string;
  ticket_type_name: string;
  created_at: string;
  notified_at: string;
}

function buildWaitlistEmailHtml(params: {
  eventName: string;
  artistName: string;
  venueName: string;
  eventDateFormatted: string;
  ticketTypeName: string;
  eventUrl: string;
  flyerUrl?: string | null;
}): string {
  const {
    eventName,
    artistName,
    venueName,
    eventDateFormatted,
    ticketTypeName,
    eventUrl,
    flyerUrl,
  } = params;

  const safeEventName = escapeHtml(eventName);
  const safeArtistName = escapeHtml(artistName);
  const safeVenueName = escapeHtml(venueName);
  const safeEventDate = escapeHtml(eventDateFormatted);
  const safeTicketTypeName = escapeHtml(ticketTypeName || 'Cualquier localidad');
  const safeEventUrl = escapeHtml(sanitizeHttpsUrl(eventUrl) ?? 'https://boletocoqueto.com');
  const validatedFlyerUrl = sanitizeHttpsUrl(flyerUrl);
  const safeFlyerUrl = validatedFlyerUrl ? escapeHtml(validatedFlyerUrl) : null;

  return `
    <!DOCTYPE html>
    <html lang="es-MX">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>¡Boletos liberados para ${safeEventName}! — BoletoCoqueto</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet">
    </head>
    <body style="margin: 0; padding: 0; background-color: #151315; font-family: 'Quicksand', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #E7E1E6;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #151315; padding: 36px 14px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; background-color: #211F21; border-radius: 16px; overflow: hidden; border: 1px solid #4B454C;">
              <!-- Brand Header -->
              <tr>
                <td style="background-color: #210B2C; padding: 30px 28px; text-align: center; border-bottom: 1px solid #4B454C;">
                  <div style="font-size: 20px; font-weight: 700; letter-spacing: -0.3px; color: #F7EDF9; margin-bottom: 14px;">
                    Boleto<span style="color: #FFD166;">Coqueto</span>
                  </div>
                  <span style="display: inline-block; background-color: #543E00; color: #FFE09E; border: 1px solid rgba(255, 209, 102, 0.35); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 5px 14px; border-radius: 999px; margin-bottom: 12px;">
                    Alerta Prioritaria · Lista de Espera
                  </span>
                  <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #F7EDF9; line-height: 1.25;">¡Se liberaron boletos!</h1>
                  <p style="margin: 8px 0 0 0; font-size: 13px; color: #DCBCE7; font-weight: 600;">${safeArtistName ? `${safeArtistName} · ` : ''}${safeEventName}</p>
                </td>
              </tr>

              ${
                safeFlyerUrl
                  ? `<tr>
                      <td style="padding: 0; background-color: #1C1A1C; text-align: center; border-bottom: 1px solid #4B454C;">
                        <img src="${safeFlyerUrl}" alt="${safeEventName}" style="width: 100%; max-height: 240px; object-fit: cover; display: block;" />
                      </td>
                    </tr>`
                  : ''
              }

              <!-- Body -->
              <tr>
                <td style="padding: 28px;">
                  <p style="font-size: 15px; color: #E7E1E6; line-height: 1.6; margin: 0 0 20px 0;">
                    Estabas anotado en la lista de espera y tenemos excelentes noticias: <strong style="font-weight: 700;">acaban de liberarse lugares</strong> para el show:
                  </p>

                  <div style="background-color: #1C1A1C; border-radius: 12px; padding: 18px 20px; border: 1px solid #4B454C; margin: 0 0 20px 0;">
                    <h2 style="margin: 0 0 10px 0; font-size: 18px; font-weight: 700; color: #E7E1E6;">${safeEventName}</h2>
                    <p style="margin: 5px 0; font-size: 13px; color: #CEC4CE;"><strong style="color: #E7E1E6;">Recinto:</strong> ${safeVenueName}</p>
                    <p style="margin: 5px 0; font-size: 13px; color: #CEC4CE;"><strong style="color: #E7E1E6;">Fecha:</strong> ${safeEventDate}</p>
                    <p style="margin: 5px 0; font-size: 13px; color: #FFD166; font-weight: 600;"><strong>Localidad solicitada:</strong> ${safeTicketTypeName}</p>
                  </div>

                  <div style="background-color: #3B234A; border-radius: 12px; padding: 14px 16px; border: 1px solid rgba(220, 188, 231, 0.3); margin: 0 0 24px 0;">
                    <p style="margin: 0; font-size: 13px; color: #F2DAFF; line-height: 1.55;">
                      <strong style="font-weight: 700;">Importante:</strong> Los boletos liberados son limitados y se asignan conforme se complete la compra en la plataforma. Te recomendamos asegurar tus boletos lo antes posible.
                    </p>
                  </div>

                  <div style="text-align: center; margin: 0 0 20px 0;">
                    <a href="${safeEventUrl}" style="display: inline-block; background-color: #FFD166; color: #261A00; font-size: 14px; font-weight: 700; padding: 13px 26px; border-radius: 8px; text-decoration: none;">
                      Comprar mis boletos ahora
                    </a>
                  </div>

                  <p style="font-size: 11px; color: #978E98; text-align: center; margin: 0; line-height: 1.5;">
                    Si el botón no abre directamente, copia y pega este enlace en tu navegador:<br>
                    <a href="${safeEventUrl}" style="color: #DCBCE7; word-break: break-all; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">${safeEventUrl}</a>
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color: #1C1A1C; padding: 18px 28px; text-align: center; border-top: 1px solid #4B454C;">
                  <p style="margin: 0; font-size: 11px; color: #978E98; line-height: 1.6;">
                    © 2026 BoletoCoqueto · boletocoqueto.com · Recibiste este correo porque te registraste en la lista de espera del evento.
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
  const ctx = createRequestContext(req, 'notify-waitlist');
  const corsHeaders = getCorsHeaders(req);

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
      endpoint: 'notify-waitlist',
      maxRequests: 10,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required environment variables before DB work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'No autenticado.' }, 401);
    }

    const supabaseAnon = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: authErr } = await supabaseAnon.auth.getUser();
    if (authErr || !caller) {
      if (authErr) {
        logWarn(ctx, 'Auth validation failed', { authError: authErr.message });
      }
      return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
    }

    addContext(ctx, { userId: caller.id });

    const body = await parseJsonBody<NotifyWaitlistPayload>(req);
    const { eventId, ticketTypeId = null, limit = 10 } = body;

    addContext(ctx, { eventId: eventId || null, ticketTypeId: ticketTypeId || null });

    if (!eventId) {
      return jsonResponse({ error: 'Falta el parámetro eventId.' }, 400);
    }

    const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 100));

    // 1. Atomically pop & mark top N pending waitlist rows via RPC (validates artist ownership / admin role)
    const { data: notifiedRows, error: rpcErr } = await supabaseAnon.rpc('notify_event_waitlist', {
      p_event_id: eventId,
      p_ticket_type_id: ticketTypeId || null,
      p_limit: safeLimit,
    });

    if (rpcErr) {
      logError(ctx, 'notify_event_waitlist RPC failed', rpcErr);
      return jsonResponse(
        {
          error: 'No tienes permisos para notificar la lista de espera o la operación no es válida.',
          code: 'FORBIDDEN',
          requestId: ctx.requestId,
        },
        403,
      );
    }

    const rows = (notifiedRows || []) as NotifiedRow[];
    if (rows.length === 0) {
      return jsonResponse({
        success: true,
        notified: [],
        emailsSent: 0,
        emailStatus: 'skipped',
      });
    }

    // 2. Fetch event metadata for the email template
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { data: event, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('id, name, event_date, flyer_url, venues(name, city), artists(name)')
      .eq('id', eventId)
      .single();

    if (eventErr) {
      logWarn(ctx, 'Failed to fetch event metadata for waitlist email template', {
        dbCode: eventErr.code,
        dbMessage: eventErr.message,
      });
    }

    const eventName = event?.name || 'Concierto';
    const artistName = (event?.artists as unknown as { name?: string })?.name || '';
    const venueObj = event?.venues as unknown as { name?: string; city?: string } | null;
    const venueName = venueObj?.name
      ? `${venueObj.name}${venueObj.city ? `, ${venueObj.city}` : ''}`
      : 'Recinto Confirmado';
    const eventDateFormatted = event?.event_date
      ? `${new Date(event.event_date).toLocaleString('es-MX', {
          timeZone: 'America/Mexico_City',
          dateStyle: 'full',
          timeStyle: 'short',
        })} hrs (CDMX)`
      : 'Fecha programada';

    const storeBaseUrl =
      Deno.env.get('STORE_APP_URL') ||
      Deno.env.get('STORE_BASE_URL') ||
      Deno.env.get('PUBLIC_STORE_URL') ||
      'https://boletocoqueto.com';
    const eventUrl = `${storeBaseUrl.replace(/\/$/, '')}/events/${encodeURIComponent(eventId)}`;

    // 3. Dispatch emails via Resend Batch API
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail =
      Deno.env.get('RESEND_FROM_EMAIL') ||
      Deno.env.get('EMAIL_FROM') ||
      'BoletoCoqueto <onboarding@resend.dev>';

    let emailStatus: 'sent' | 'simulated' | 'failed' = 'simulated';
    let emailsSent = 0;

    if (resendApiKey) {
      const safeSubject = sanitizeSubject(`🎟️ ¡Boletos disponibles para ${eventName}! — Lista de Espera`);
      const safeFlyerUrl = sanitizeHttpsUrl(event?.flyer_url ?? null);
      const batchPayload = rows.map((row) => ({
        from: fromEmail,
        to: [row.email],
        subject: safeSubject,
        html: buildWaitlistEmailHtml({
          eventName,
          artistName,
          venueName,
          eventDateFormatted,
          ticketTypeName: row.ticket_type_name || 'Cualquier localidad',
          eventUrl,
          flyerUrl: safeFlyerUrl,
        }),
      }));

      try {
        const resendRes = await resilientFetch(
          'https://api.resend.com/emails/batch',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(batchPayload),
          },
          {
            service: 'resend',
            timeoutMs: 12_000,
            maxRetries: 0,
            retryable: false,
            ctx,
          },
        );

        if (resendRes.ok) {
          emailStatus = 'sent';
          emailsSent = rows.length;
        } else {
          const errText = await resendRes.text().catch(() => '');
          logError(ctx, 'Resend batch waitlist error', undefined, {
            status: resendRes.status,
            detail: errText.slice(0, 300),
            recipientCount: rows.length,
          });
          emailStatus = 'failed';
        }
      } catch (resendErr) {
        logError(ctx, 'Resend batch waitlist request failed', resendErr, {
          recipientCount: rows.length,
        });
        emailStatus = 'failed';
      }
    } else {
      console.log(
        `[notify-waitlist:simulated] Would send ${rows.length} waitlist emails for event ${eventName} (${eventId}).`,
      );
      emailsSent = rows.length;
    }

    return jsonResponse({
      success: true,
      notified: rows,
      emailsSent,
      emailStatus,
    });
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders, 'Error interno al notificar lista de espera.');
  }
});
