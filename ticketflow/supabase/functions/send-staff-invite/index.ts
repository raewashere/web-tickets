// supabase/functions/send-staff-invite/index.ts
// Edge Function: Sends doorman admission staff invitation email.
// Uses Resend API (or simulation mode if API key is not yet set).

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

interface InviteStaffPayload {
  eventId: string;
  email: string;
  token: string;
  invitedBy?: string;
}

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'send-staff-invite');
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
      endpoint: 'send-staff-invite',
      maxRequests: 15,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required env vars before DB work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Unauthorized: missing token.' }, 401);
    }

    const supabaseAnon = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: authErr } = await supabaseAnon.auth.getUser();
    if (authErr || !caller) {
      if (authErr) {
        logWarn(ctx, 'Auth validation failed', { authError: authErr.message });
      }
      return jsonResponse({ error: 'Unauthorized: invalid session.' }, 401);
    }

    addContext(ctx, { userId: caller.id });

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await parseJsonBody<InviteStaffPayload>(req);
    const { eventId, email, token } = body;

    addContext(ctx, { eventId: eventId || null });

    if (!eventId || !email || !token) {
      return jsonResponse(
        { error: 'Missing required parameters (eventId, email, token).' },
        400,
      );
    }

    // 1. Fetch event and verify caller is the event's artist owner or a Super-Admin
    const { data: event, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('name, event_date, artist_id, artists(user_id), venues(name)')
      .eq('id', eventId)
      .single();

    if (eventErr || !event) {
      if (eventErr && eventErr.code !== 'PGRST116') {
        logWarn(ctx, 'Error fetching event for staff invite', {
          dbCode: eventErr.code,
          dbMessage: eventErr.message,
        });
      }
      return jsonResponse({ error: 'Event not found.' }, 404);
    }

    const artistOwnerId = (event.artists as unknown as { user_id?: string })?.user_id;
    if (artistOwnerId !== caller.id) {
      const { data: adminRole, error: roleErr } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', caller.id)
        .eq('role', 'admin')
        .maybeSingle();

      if (roleErr) {
        logError(ctx, 'Failed to verify admin role for staff invite', roleErr);
        return jsonResponse({ error: 'No se pudo verificar los permisos.' }, 500);
      }

      if (!adminRole) {
        return jsonResponse(
          { error: 'Forbidden: only the event organizer or an admin can invite staff.' },
          403,
        );
      }
    }

    // Verify the invitation token actually exists in staff_invitations for this event & email
    const { data: inviteRow, error: inviteErr } = await supabaseAdmin
      .from('staff_invitations')
      .select('id')
      .eq('event_id', eventId)
      .eq('email', email.trim().toLowerCase())
      .eq('token', token)
      .maybeSingle();

    if (inviteErr) {
      logError(ctx, 'Failed to validate staff invitation token', inviteErr);
      return jsonResponse({ error: 'No se pudo validar la invitación.' }, 500);
    }

    if (!inviteRow) {
      return jsonResponse({ error: 'Invalid staff invitation token.' }, 400);
    }

    addContext(ctx, { inviteId: inviteRow.id, recipientRole: 'doorman' });

    const eventName = event.name || 'Concierto';
    const venueName = (event.venues as unknown as { name?: string })?.name || 'Recinto Oficial';
    const eventDate = event.event_date
      ? `${new Date(event.event_date).toLocaleString('es-MX', {
          timeZone: 'America/Mexico_City',
          dateStyle: 'full',
          timeStyle: 'short',
        })} hrs (CDMX)`
      : 'Fecha programada';

    const adminAppUrl = Deno.env.get('ADMIN_APP_URL') || 'https://admin.boletocoqueto.com';
    const rawInviteUrl = `${adminAppUrl.replace(/\/$/, '')}/staff-invite?token=${encodeURIComponent(token)}`;
    const inviteUrl = sanitizeHttpsUrl(rawInviteUrl) ?? 'https://admin.boletocoqueto.com';

    // SEC-12: Escape all dynamic fields before HTML interpolation
    const safeEventName = escapeHtml(eventName);
    const safeVenueName = escapeHtml(venueName);
    const safeEventDate = escapeHtml(eventDate);
    const safeInviteUrl = escapeHtml(inviteUrl);

    // 2. Build HTML Template (BoletoCoqueto M3 Dark Neutral Theme)
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="es-MX">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Invitación al Control de Acceso — BoletoCoqueto</title>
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
                      Control de Acceso Oficial
                    </span>
                    <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #F7EDF9; line-height: 1.25;">Invitación para validar boletos</h1>
                  </td>
                </tr>

                <!-- Body -->
                <tr>
                  <td style="padding: 28px;">
                    <p style="font-size: 15px; color: #E7E1E6; line-height: 1.6; margin: 0 0 20px 0;">
                      ¡Hola! Has sido invitado como parte del <strong style="font-weight: 700;">equipo oficial de control de acceso</strong> para recibir asistentes y escanear los códigos QR en puerta para:
                    </p>

                    <div style="background-color: #1C1A1C; border-radius: 12px; padding: 18px 20px; border: 1px solid #4B454C; margin: 0 0 22px 0;">
                      <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: #FFD166;">${safeEventName}</h2>
                      <p style="margin: 4px 0; font-size: 13px; color: #CEC4CE;"><strong style="color: #E7E1E6;">Recinto:</strong> ${safeVenueName}</p>
                      <p style="margin: 4px 0; font-size: 13px; color: #CEC4CE;"><strong style="color: #E7E1E6;">Fecha:</strong> ${safeEventDate}</p>
                    </div>

                    <p style="font-size: 13px; color: #CEC4CE; line-height: 1.6; margin: 0 0 24px 0;">
                      Haz clic en el botón de abajo para aceptar tu invitación y habilitar tu escáner QR en vivo (con soporte offline en puerta):
                    </p>

                    <div style="text-align: center; margin: 0 0 24px 0;">
                      <a href="${safeInviteUrl}" style="display: inline-block; background-color: #FFD166; color: #261A00; font-size: 14px; font-weight: 700; padding: 13px 26px; border-radius: 8px; text-decoration: none;">
                        Activar mi acceso de portero
                      </a>
                    </div>

                    <p style="font-size: 11px; color: #978E98; line-height: 1.5; margin: 0;">
                      Si el botón no abre directamente, copia y pega este enlace seguro en tu navegador:<br>
                      <a href="${safeInviteUrl}" style="color: #DCBCE7; word-break: break-all; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">${safeInviteUrl}</a>
                    </p>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td style="background-color: #1C1A1C; padding: 18px 28px; text-align: center; border-top: 1px solid #4B454C;">
                    <p style="margin: 0; font-size: 11px; color: #978E98; line-height: 1.6;">
                      © 2026 BoletoCoqueto · boletocoqueto.com · Panel de organizadores y staff en puerta.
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

    // 3. Send email with Resend
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    let emailStatus = 'simulated';
    let emailError: string | null = null;

    if (resendApiKey) {
      const fromEmail =
        Deno.env.get('RESEND_FROM_EMAIL') ||
        Deno.env.get('EMAIL_FROM') ||
        'BoletoCoqueto <onboarding@resend.dev>';
      try {
        const res = await resilientFetch(
          'https://api.resend.com/emails',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [email],
              subject: sanitizeSubject(`🛡️ Invitación de Control de Acceso — ${eventName}`),
              html: htmlContent,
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

        if (res.ok) {
          emailStatus = 'sent';
        } else {
          const errText = await res.text().catch(() => '');
          logError(ctx, 'Resend staff invite email error', undefined, {
            status: res.status,
            detail: errText.slice(0, 300),
          });
          emailStatus = 'failed';
          // Rule 6: Return user-safe message, never leak raw Resend API body
          emailError = 'No se pudo enviar el correo de invitación. Intenta de nuevo.';
        }
      } catch (resendErr) {
        logError(ctx, 'Resend staff invite request failed', resendErr);
        emailStatus = 'failed';
        emailError = 'No se pudo conectar con el servicio de correo. Intenta de nuevo.';
      }
    } else {
      // Rule 7: NEVER log inviteUrl or secret token — log only sanitized metadata
      console.log(
        JSON.stringify({
          level: 'info',
          fn: ctx.fn,
          requestId: ctx.requestId,
          message: 'Simulated staff invitation email',
          eventId,
          recipientRole: 'doorman',
          inviteId: inviteRow.id,
        }),
      );
    }

    return jsonResponse(
      {
        success: emailStatus !== 'failed',
        recipient: email,
        status: emailStatus,
        error: emailError,
        inviteUrl,
      },
      200,
    );
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders);
  }
});
