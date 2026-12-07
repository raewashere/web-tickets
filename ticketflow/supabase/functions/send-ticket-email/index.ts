// supabase/functions/send-ticket-email/index.ts
// Edge Function: Sends transactional order confirmation & ticket access email to buyer.
// Uses Resend API (or SMTP / fallback preview logger if key is not configured).

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface OrderEmailPayload {
  orderId: string;
  recipientEmail?: string;
  accessToken?: string;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json() as OrderEmailPayload;
    const { orderId, accessToken } = body;

    if (!orderId) {
      return new Response(JSON.stringify({ error: 'Missing orderId parameter.' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // 1. Fetch order details with relations
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select('*, events(*, venues(*), artists(*)), order_items(*, ticket_types(*)), profiles(display_name)')
      .eq('id', orderId)
      .single();

    if (orderErr || !order) {
      return new Response(JSON.stringify({ error: 'Order not found.' }), {
        status: 404,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // 2. Verify authorization: internal service_role, order's access_token, or authenticated owner/admin
    const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim() ?? '';
    const isServiceRole = bearerToken !== '' && bearerToken === serviceRoleKey;
    const hasValidAccessToken = Boolean(accessToken && order.access_token && accessToken === order.access_token);

    if (!isServiceRole && !hasValidAccessToken) {
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      const supabaseAnon = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: caller }, error: callerErr } = await supabaseAnon.auth.getUser();
      if (callerErr || !caller) {
        return new Response(JSON.stringify({ error: 'Invalid session token.' }), {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
      if (order.customer_id !== caller.id) {
        const { data: adminRole } = await supabaseAdmin
          .from('user_roles')
          .select('role')
          .eq('user_id', caller.id)
          .eq('role', 'admin')
          .maybeSingle();
        if (!adminRole) {
          return new Response(JSON.stringify({ error: 'Forbidden' }), {
            status: 403,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
      }
    }

    // 3. Resolve recipient email strictly from the order (prevents email spoofing/exfiltration)
    let targetEmail: string | undefined = order.guest_email || undefined;
    if (!targetEmail && order.customer_id) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(order.customer_id);
      targetEmail = userData?.user?.email;
    }

    if (!targetEmail) {
      return new Response(JSON.stringify({ error: 'Customer email not found.' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const customerName = order.profiles?.display_name || order.guest_name || targetEmail.split('@')[0];
    const eventName = order.events?.name || 'Espectáculo';
    const venueName = order.events?.venues?.name || 'Recinto Confirmado';
    const eventDate = order.events?.event_date
      ? new Date(order.events.event_date).toLocaleString('es-MX', { dateStyle: 'full', timeStyle: 'short' })
      : 'Fecha por confirmar';
    const storeBaseUrl =
      Deno.env.get('STORE_BASE_URL') ||
      Deno.env.get('STORE_APP_URL') ||
      'https://boletocoqueto.com';
    const ticketUrl = `${storeBaseUrl}/ticket/${order.id}?token=${order.access_token}`;
    const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=TICKETFLOW-AUTH-${order.id}`;

    // 3. Build Items HTML table (BoletoCoqueto M3 Dark Neutral Theme)
    const itemsHtml = (order.order_items || [])
      .map((item: { ticket_types?: { name: string; sku: string }; quantity: number; unit_price: number; total: number }) => `
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #4B454C; color: #E7E1E6; font-size: 14px;">
            <strong style="font-weight: 700;">${item.ticket_types?.name || 'Boleto'}</strong>
            <span style="font-size: 11px; color: #CEC4CE; display: block; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px;">SKU: ${item.ticket_types?.sku || '-'}</span>
          </td>
          <td style="padding: 12px 8px; border-bottom: 1px solid #4B454C; color: #E7E1E6; text-align: center; font-size: 14px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">
            ${item.quantity}
          </td>
          <td style="padding: 12px 0; border-bottom: 1px solid #4B454C; color: #E7E1E6; text-align: right; font-size: 14px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap;">
            $${Number(item.unit_price).toFixed(2)} MXN
          </td>
        </tr>
      `)
      .join('');

    // 4. Email Theme Configuration & Responsive HTML Email Template (BoletoCoqueto M3)
    const EMAIL_THEME = {
      surface: '#151315',
      cardBg: '#211F21',
      subcardBg: '#1C1A1C',
      headerBg: '#210B2C',
      text: '#E7E1E6',
      textVariant: '#CEC4CE',
      muted: '#978E98',
      primary: '#DCBCE7',
      primaryContainer: '#3B234A',
      onPrimaryContainer: '#F2DAFF',
      ctaBg: '#FFD166',
      ctaText: '#261A00',
      tertiaryContainer: '#543E00',
      onTertiaryContainer: '#FFE09E',
      border: '#4B454C',
    };

    const orderShortId = order.id.substring(0, 8).toUpperCase();
    const isCourtesy = Number(order.total) === 0;

    const htmlEmail = `
      <!DOCTYPE html>
      <html lang="es-MX">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Confirmación de Compra — BoletoCoqueto</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Quicksand:wght@500;600;700&display=swap" rel="stylesheet">
      </head>
      <body style="margin: 0; padding: 0; background-color: ${EMAIL_THEME.surface}; font-family: 'Quicksand', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: ${EMAIL_THEME.text};">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: ${EMAIL_THEME.surface}; padding: 36px 14px;">
          <tr>
            <td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; background-color: ${EMAIL_THEME.cardBg}; border-radius: 16px; overflow: hidden; border: 1px solid ${EMAIL_THEME.border};">
                <!-- Brand Header -->
                <tr>
                  <td style="background-color: ${EMAIL_THEME.headerBg}; padding: 30px 28px; text-align: center; border-bottom: 1px solid ${EMAIL_THEME.border};">
                    <div style="font-size: 20px; font-weight: 700; letter-spacing: -0.3px; color: #F7EDF9; margin-bottom: 14px;">
                      Boleto<span style="color: ${EMAIL_THEME.ctaBg};">Coqueto</span>
                    </div>
                    <span style="display: inline-block; background-color: ${EMAIL_THEME.primaryContainer}; color: ${EMAIL_THEME.onPrimaryContainer}; border: 1px solid rgba(220, 188, 231, 0.35); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 5px 14px; border-radius: 999px; margin-bottom: 12px;">
                      Pase Digital Oficial
                    </span>
                    <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #F7EDF9; line-height: 1.25;">¡Tus boletos están listos!</h1>
                    <p style="margin: 8px 0 0 0; font-size: 13px; color: ${EMAIL_THEME.primary}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">Orden #${orderShortId}</p>
                  </td>
                </tr>

                <!-- Body -->
                <tr>
                  <td style="padding: 28px;">
                    <p style="font-size: 15px; line-height: 1.6; color: ${EMAIL_THEME.text}; margin: 0 0 20px 0;">
                      Hola <strong style="font-weight: 700;">${customerName}</strong>, tu orden ha sido confirmada con éxito. Aquí tienes tu pase digital con código QR oficial.
                    </p>

                    <!-- Event Summary Subcard -->
                    <div style="background-color: ${EMAIL_THEME.subcardBg}; border-radius: 12px; padding: 18px 20px; border: 1px solid ${EMAIL_THEME.border}; margin: 0 0 24px 0;">
                      <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: ${EMAIL_THEME.text};">${eventName}</h2>
                      <p style="margin: 4px 0; font-size: 13px; color: ${EMAIL_THEME.textVariant};"><strong style="color: ${EMAIL_THEME.text};">Recinto:</strong> ${venueName}</p>
                      <p style="margin: 4px 0; font-size: 13px; color: ${EMAIL_THEME.textVariant};"><strong style="color: ${EMAIL_THEME.text};">Fecha:</strong> ${eventDate}</p>
                    </div>

                    <!-- Items Table -->
                    <h3 style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: ${EMAIL_THEME.primary}; margin: 0 0 10px 0;">Detalle de boletos</h3>
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 18px;">
                      <thead>
                        <tr>
                          <th align="left" style="padding-bottom: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: ${EMAIL_THEME.muted}; border-bottom: 1px solid ${EMAIL_THEME.border};">Localidad</th>
                          <th align="center" style="padding-bottom: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: ${EMAIL_THEME.muted}; border-bottom: 1px solid ${EMAIL_THEME.border};">Cant.</th>
                          <th align="right" style="padding-bottom: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: ${EMAIL_THEME.muted}; border-bottom: 1px solid ${EMAIL_THEME.border};">Precio</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${itemsHtml}
                      </tbody>
                    </table>

                    <!-- Totals -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="padding-top: 6px; margin-bottom: 24px;">
                      <tr>
                        <td style="font-size: 13px; color: ${EMAIL_THEME.textVariant}; padding: 4px 0;">Subtotal:</td>
                        <td align="right" style="font-size: 13px; color: ${EMAIL_THEME.text}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">$${Number(order.subtotal).toFixed(2)} MXN</td>
                      </tr>
                      ${order.discount_amount > 0 ? `
                      <tr>
                        <td style="font-size: 13px; color: ${EMAIL_THEME.primary}; padding: 4px 0; font-weight: 700;">Descuento:</td>
                        <td align="right" style="font-size: 13px; color: ${EMAIL_THEME.primary}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">-$${Number(order.discount_amount).toFixed(2)} MXN</td>
                      </tr>` : ''}
                      <tr>
                        <td style="font-size: 15px; font-weight: 700; color: ${EMAIL_THEME.text}; padding: 12px 0 0 0; border-top: 1px solid ${EMAIL_THEME.border};">Total pagado:</td>
                        <td align="right" style="font-size: 17px; font-weight: 700; color: ${EMAIL_THEME.ctaBg}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; padding: 12px 0 0 0; border-top: 1px solid ${EMAIL_THEME.border};">
                          ${isCourtesy ? 'Cortesía ($0.00 MXN)' : `$${Number(order.total).toFixed(2)} MXN`}
                        </td>
                      </tr>
                    </table>

                    <!-- QR Code & Direct Ticket Link -->
                    <div style="background-color: ${EMAIL_THEME.subcardBg}; border-radius: 12px; padding: 24px 20px; margin: 0 0 20px 0; text-align: center; border: 1px solid ${EMAIL_THEME.border};">
                      <p style="margin: 0 0 14px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: ${EMAIL_THEME.ctaBg};">
                        Código QR Oficial de Acceso
                      </p>
                      <div style="display: inline-block; background-color: #FFFFFF; padding: 14px; border-radius: 12px;">
                        <img src="${qrImageUrl}" alt="Código QR de acceso Orden #${orderShortId}" width="200" height="200" style="display: block; border: 0;" />
                      </div>
                      <p style="margin: 12px 0 18px 0; font-size: 12px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; color: ${EMAIL_THEME.textVariant};">
                        BOLETOCOQUETO-PASS-${orderShortId}
                      </p>
                      <a href="${ticketUrl}" target="_blank" style="display: inline-block; background-color: ${EMAIL_THEME.ctaBg}; color: ${EMAIL_THEME.ctaText}; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px;">
                        Ver y descargar mi boleto digital
                      </a>
                    </div>

                    <!-- Access Instructions -->
                    <div style="background-color: ${EMAIL_THEME.primaryContainer}; border-radius: 12px; padding: 16px 18px; border: 1px solid rgba(220, 188, 231, 0.3);">
                      <p style="margin: 0; font-size: 13px; color: ${EMAIL_THEME.onPrimaryContainer}; line-height: 1.55;">
                        <strong style="font-weight: 700;">Instrucciones de acceso:</strong> Presenta el código QR de este correo o abre el enlace superior desde tu celular en la entrada del recinto. No compartas tu enlace ni tu código QR con terceros.
                      </p>
                    </div>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td style="background-color: ${EMAIL_THEME.subcardBg}; padding: 18px 28px; text-align: center; border-top: 1px solid ${EMAIL_THEME.border};">
                    <p style="margin: 0; font-size: 11px; color: ${EMAIL_THEME.muted}; line-height: 1.6;">
                      © 2026 BoletoCoqueto · boletocoqueto.com<br>
                      Boletos digitales con código QR antifraude · Todos los precios en MXN.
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

    // 5. Send via Resend API if API Key is configured
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    let emailStatus = 'simulated';

    if (resendApiKey) {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from:
            Deno.env.get('RESEND_FROM_EMAIL') ||
            Deno.env.get('EMAIL_FROM') ||
            'BoletoCoqueto <onboarding@resend.dev>',
          to: [targetEmail],
          subject: `🎟️ Tus Boletos para ${eventName} — Orden #${order.id.substring(0, 8).toUpperCase()}`,
          html: htmlEmail,
        }),
      });

      if (resendRes.ok) {
        emailStatus = 'sent';
      } else {
        const errText = await resendRes.text();
        console.error('Resend API error:', errText);
        emailStatus = 'failed';
      }
    } else {
      console.log(`[send-ticket-email:simulated] Email to ${targetEmail} for order ${orderId} generated successfully.`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        orderId,
        recipient: targetEmail,
        status: emailStatus,
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    console.error('send-ticket-email error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  }
});
