// supabase/functions/send-ticket-email/index.ts
// Edge Function: Sends transactional order confirmation & ticket access email to buyer.
// Uses Resend API (or fallback preview logger if key is not configured).
//
// Security hardening:
//   - SEC-06: Generates QR code PNG locally (pure TS + CompressionStream) and embeds it
//             via CID attachment — never leaks qr_token/order ID to third-party QR APIs.
//   - SEC-12: Escapes all dynamic HTML fields, sanitizes subject and URLs.
//   - SEC-15: Uses strict CORS origin allowlist.
//   - Anti-spam: 120-second resend cooldown via orders.last_email_sent_at for non-service calls.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import QRCode from 'https://esm.sh/qrcode@1.5.4';
import {
  escapeHtml,
  getCorsHeaders,
  sanitizeHttpsUrl,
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
import { requireSupabaseEnv } from '../_shared/paypal.ts';
import { applyApiEdgeControls } from '../_shared/api-standards.ts';

const EMAIL_COOLDOWN_MS = 120_000; // 2 minutes anti-spam cooldown

interface OrderEmailPayload {
  orderId: string;
  recipientEmail?: string;
  accessToken?: string;
}

// ---------------------------------------------------------------------------
// Pure TypeScript QR PNG encoder (no <canvas>, no external services)
// ---------------------------------------------------------------------------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

async function zlibDeflate(raw: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const readPromise = new Response(cs.readable).arrayBuffer();
  const writer = cs.writable.getWriter();
  let closed = false;
  try {
    await writer.write(raw);
    await writer.close();
    closed = true;
    const compressed = await readPromise;
    return new Uint8Array(compressed);
  } catch (err) {
    if (!closed) {
      await writer.abort(err).catch(() => undefined);
    }
    await readPromise.catch(() => undefined);
    throw err;
  } finally {
    writer.releaseLock();
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function generateQrPngBase64(payload: string, targetSize = 220): Promise<string> {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'H' });
  const modules = qr.modules;
  const moduleCount = modules.size;
  const margin = 4;
  const totalModules = moduleCount + margin * 2;
  const scale = Math.max(4, Math.ceil(targetSize / totalModules));
  const size = totalModules * scale;

  // Raw PNG scanlines: 8-bit Truecolor RGB (colorType = 2), filter byte 0 per row
  const stride = 1 + size * 3;
  const raw = new Uint8Array(size * stride);
  raw.fill(255);

  for (let y = 0; y < size; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // Filter: None
    const modY = Math.floor(y / scale) - margin;
    if (modY < 0 || modY >= moduleCount) continue;

    for (let x = 0; x < size; x++) {
      const modX = Math.floor(x / scale) - margin;
      if (modX < 0 || modX >= moduleCount) continue;
      if (modules.get(modY, modX)) {
        const px = rowOffset + 1 + x * 3;
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
      }
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size, false);
  ihdrView.setUint32(4, size, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idatData = await zlibDeflate(raw);
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', idatData);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let offset = 0;
  png.set(signature, offset); offset += signature.length;
  png.set(ihdrChunk, offset); offset += ihdrChunk.length;
  png.set(idatChunk, offset); offset += idatChunk.length;
  png.set(iendChunk, offset);

  return uint8ToBase64(png);
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

serve(async (req: Request) => {
  const ctx = createRequestContext(req, 'send-ticket-email');
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  let responseHeaders = corsHeaders;

  const jsonResponse = (payload: unknown, status = 200, extraHeaders?: Record<string, string>) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        ...responseHeaders,
        'Content-Type': 'application/json',
        'X-Request-Id': ctx.requestId,
        ...extraHeaders,
      },
    });

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const { headers: apiHeaders } = applyApiEdgeControls(req, corsHeaders, {
      endpoint: 'send-ticket-email',
      maxRequests: 10,
      windowMs: 60_000,
    }, ctx);
    responseHeaders = apiHeaders;

    // Fail fast: validate required env vars before DB work
    const { url: supabaseUrl, serviceRoleKey, anonKey } = requireSupabaseEnv();
    const authHeader = req.headers.get('Authorization');

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await parseJsonBody<OrderEmailPayload>(req);
    const { orderId, accessToken } = body;

    addContext(ctx, { orderId: orderId || null });

    if (!orderId) {
      return jsonResponse({ error: 'Missing orderId parameter.' }, 400);
    }

    // 1. Fetch order details with relations (disambiguate customer_id vs checked_in_by FK to profiles)
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select('*, events(*, venues(*), artists(*)), order_items(*, ticket_types(*)), profiles:profiles!orders_customer_id_fkey(display_name)')
      .eq('id', orderId)
      .single();

    if (orderErr || !order) {
      if (orderErr && orderErr.code !== 'PGRST116') {
        logWarn(ctx, 'Error fetching order for ticket email', {
          dbCode: orderErr.code,
          dbMessage: orderErr.message,
        });
      }
      return jsonResponse({ error: 'Order not found.' }, 404);
    }

    addContext(ctx, { eventId: order.event_id ?? null });

    // 2. Verify authorization: internal service_role, order's access_token, or authenticated owner/admin
    const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim() ?? '';
    const isServiceRole =
      bearerToken !== '' &&
      serviceRoleKey !== '' &&
      timingSafeEqual(bearerToken, serviceRoleKey);
    const hasValidAccessToken = Boolean(
      accessToken &&
      order.access_token &&
      timingSafeEqual(String(accessToken), String(order.access_token)),
    );

    if (!isServiceRole && !hasValidAccessToken) {
      if (!authHeader) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const supabaseAnon = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: caller }, error: callerErr } = await supabaseAnon.auth.getUser();
      if (callerErr || !caller) {
        if (callerErr) {
          logWarn(ctx, 'Auth validation failed', { authError: callerErr.message });
        }
        return jsonResponse({ error: 'Invalid session token.' }, 401);
      }
      addContext(ctx, { userId: caller.id });
      if (order.customer_id !== caller.id) {
        const { data: adminRole, error: roleErr } = await supabaseAdmin
          .from('user_roles')
          .select('role')
          .eq('user_id', caller.id)
          .eq('role', 'admin')
          .maybeSingle();
        if (roleErr) {
          logError(ctx, 'Failed to verify admin role', roleErr);
          return jsonResponse({ error: 'No se pudo verificar los permisos.' }, 500);
        }
        if (!adminRole) {
          return jsonResponse({ error: 'Forbidden' }, 403);
        }
      }
    }

    // 2b. Anti-spam cooldown (120 seconds) for non-service_role invocations
    if (!isServiceRole && order.last_email_sent_at) {
      const lastSentMs = new Date(order.last_email_sent_at).getTime();
      const elapsedMs = Date.now() - lastSentMs;
      if (Number.isFinite(elapsedMs) && elapsedMs < EMAIL_COOLDOWN_MS) {
        const retryAfterSec = Math.max(1, Math.ceil((EMAIL_COOLDOWN_MS - elapsedMs) / 1000));
        return jsonResponse(
          { error: 'Espera 2 minutos antes de reenviar tu boleto.' },
          429,
          { 'Retry-After': String(retryAfterSec) },
        );
      }
    }

    // 3. Resolve recipient email strictly from the order (prevents email spoofing/exfiltration)
    let targetEmail: string | undefined = order.guest_email || undefined;
    if (!targetEmail && order.customer_id) {
      const { data: userData, error: userLookupErr } = await supabaseAdmin.auth.admin.getUserById(order.customer_id);
      if (userLookupErr) {
        logWarn(ctx, 'Failed to look up customer email via auth.admin.getUserById', {
          customerId: order.customer_id,
          authError: userLookupErr.message,
        });
      }
      targetEmail = userData?.user?.email;
    }

    if (!targetEmail) {
      return jsonResponse({ error: 'Customer email not found.' }, 400);
    }

    const customerName = order.profiles?.display_name || order.guest_name || targetEmail.split('@')[0];
    const eventName = order.events?.name || 'Espectáculo';
    const venueName = order.events?.venues?.name || 'Recinto Confirmado';
    const eventDate = order.events?.event_date
      ? `${new Date(order.events.event_date).toLocaleString('es-MX', {
          timeZone: 'America/Mexico_City',
          dateStyle: 'full',
          timeStyle: 'short',
        })} hrs (CDMX)`
      : 'Fecha por confirmar';
    const storeBaseUrl =
      Deno.env.get('STORE_BASE_URL') ||
      Deno.env.get('STORE_APP_URL') ||
      'https://boletocoqueto.com';
    const rawTicketUrl = `${storeBaseUrl.replace(/\/$/, '')}/ticket/${encodeURIComponent(order.id)}?token=${encodeURIComponent(order.access_token ?? '')}`;
    const safeTicketUrl = escapeHtml(sanitizeHttpsUrl(rawTicketUrl) ?? 'https://boletocoqueto.com');

    // SEC-06: Generate QR PNG locally inside the Edge Function using order.qr_token
    const qrPayload = String(order.qr_token || `TICKETFLOW-AUTH-${order.id}`);
    const qrPngBase64 = await generateQrPngBase64(qrPayload, 220);

    // SEC-12: Escape all dynamic fields before HTML interpolation
    const safeCustomerName = escapeHtml(customerName);
    const safeEventName = escapeHtml(eventName);
    const safeVenueName = escapeHtml(venueName);
    const safeEventDate = escapeHtml(eventDate);
    const orderShortId = String(order.id).substring(0, 8).toUpperCase();
    const safeOrderShortId = escapeHtml(orderShortId);

    // 4. Build Items HTML table (BoletoCoqueto M3 Dark Neutral Theme)
    const itemsHtml = (order.order_items || [])
      .map((item: { ticket_types?: { name?: string; sku?: string }; quantity: number; unit_price: number; total: number }) => `
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #4B454C; color: #E7E1E6; font-size: 14px;">
            <strong style="font-weight: 700;">${escapeHtml(item.ticket_types?.name || 'Boleto')}</strong>
            <span style="font-size: 11px; color: #CEC4CE; display: block; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px;">SKU: ${escapeHtml(item.ticket_types?.sku || '-')}</span>
          </td>
          <td style="padding: 12px 8px; border-bottom: 1px solid #4B454C; color: #E7E1E6; text-align: center; font-size: 14px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;">
            ${Number(item.quantity) || 0}
          </td>
          <td style="padding: 12px 0; border-bottom: 1px solid #4B454C; color: #E7E1E6; text-align: right; font-size: 14px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap;">
            $${Number(item.unit_price || 0).toFixed(2)} MXN
          </td>
        </tr>
      `)
      .join('');

    // 5. Email Theme Configuration & Responsive HTML Email Template (BoletoCoqueto M3)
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
                    <p style="margin: 8px 0 0 0; font-size: 13px; color: ${EMAIL_THEME.primary}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">Orden #${safeOrderShortId}</p>
                  </td>
                </tr>

                <!-- Body -->
                <tr>
                  <td style="padding: 28px;">
                    <p style="font-size: 15px; line-height: 1.6; color: ${EMAIL_THEME.text}; margin: 0 0 20px 0;">
                      Hola <strong style="font-weight: 700;">${safeCustomerName}</strong>, tu orden ha sido confirmada con éxito. Aquí tienes tu pase digital con código QR oficial.
                    </p>

                    <!-- Event Summary Subcard -->
                    <div style="background-color: ${EMAIL_THEME.subcardBg}; border-radius: 12px; padding: 18px 20px; border: 1px solid ${EMAIL_THEME.border}; margin: 0 0 24px 0;">
                      <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: ${EMAIL_THEME.text};">${safeEventName}</h2>
                      <p style="margin: 4px 0; font-size: 13px; color: ${EMAIL_THEME.textVariant};"><strong style="color: ${EMAIL_THEME.text};">Recinto:</strong> ${safeVenueName}</p>
                      <p style="margin: 4px 0; font-size: 13px; color: ${EMAIL_THEME.textVariant};"><strong style="color: ${EMAIL_THEME.text};">Fecha:</strong> ${safeEventDate}</p>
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
                        <td align="right" style="font-size: 13px; color: ${EMAIL_THEME.text}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">$${Number(order.subtotal || 0).toFixed(2)} MXN</td>
                      </tr>
                      ${Number(order.discount_amount) > 0 ? `
                      <tr>
                        <td style="font-size: 13px; color: ${EMAIL_THEME.primary}; padding: 4px 0; font-weight: 700;">Descuento:</td>
                        <td align="right" style="font-size: 13px; color: ${EMAIL_THEME.primary}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600;">-$${Number(order.discount_amount).toFixed(2)} MXN</td>
                      </tr>` : ''}
                      <tr>
                        <td style="font-size: 15px; font-weight: 700; color: ${EMAIL_THEME.text}; padding: 12px 0 0 0; border-top: 1px solid ${EMAIL_THEME.border};">Total pagado:</td>
                        <td align="right" style="font-size: 17px; font-weight: 700; color: ${EMAIL_THEME.ctaBg}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; padding: 12px 0 0 0; border-top: 1px solid ${EMAIL_THEME.border};">
                          ${isCourtesy ? 'Cortesía ($0.00 MXN)' : `$${Number(order.total || 0).toFixed(2)} MXN`}
                        </td>
                      </tr>
                    </table>

                    <!-- QR Code & Direct Ticket Link -->
                    <div style="background-color: ${EMAIL_THEME.subcardBg}; border-radius: 12px; padding: 24px 20px; margin: 0 0 20px 0; text-align: center; border: 1px solid ${EMAIL_THEME.border};">
                      <p style="margin: 0 0 14px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: ${EMAIL_THEME.ctaBg};">
                        Código QR Oficial de Acceso
                      </p>
                      <div style="display: inline-block; background-color: #FFFFFF; padding: 14px; border-radius: 12px;">
                        <img src="cid:ticket-qr" alt="Código QR de acceso Orden #${safeOrderShortId}" width="200" height="200" style="display: block; border: 0;" />
                      </div>
                      <p style="margin: 12px 0 18px 0; font-size: 12px; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; color: ${EMAIL_THEME.textVariant};">
                        BOLETOCOQUETO-PASS-${safeOrderShortId}
                      </p>
                      <a href="${safeTicketUrl}" target="_blank" style="display: inline-block; background-color: ${EMAIL_THEME.ctaBg}; color: ${EMAIL_THEME.ctaText}; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px;">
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

    // 6. Send via Resend API with inline PNG CID attachment
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    let emailStatus: 'sent' | 'simulated' | 'failed' = 'simulated';
    const subject = sanitizeSubject(`🎟️ Tus Boletos para ${eventName} — Orden #${orderShortId}`);

    if (resendApiKey) {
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
              from:
                Deno.env.get('RESEND_FROM_EMAIL') ||
                Deno.env.get('EMAIL_FROM') ||
                'BoletoCoqueto <onboarding@resend.dev>',
              to: [targetEmail],
              subject,
              html: htmlEmail,
              attachments: [
                {
                  filename: 'boleto-qr.png',
                  content: qrPngBase64,
                  content_type: 'image/png',
                  content_id: 'ticket-qr',
                },
              ],
            }),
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
        } else {
          const errText = await resendRes.text().catch(() => '');
          logError(ctx, 'Resend ticket email error', undefined, {
            status: resendRes.status,
            detail: errText.slice(0, 300),
          });
          emailStatus = 'failed';
        }
      } catch (resendErr) {
        logError(ctx, 'Resend ticket email request failed', resendErr);
        emailStatus = 'failed';
      }
    } else {
      console.log(`[send-ticket-email:simulated] Ticket email for order ${orderId} generated with local PNG QR (${qrPngBase64.length} b64 chars).`);
    }

    // Update last_email_sent_at upon successful send/simulation for cooldown enforcement
    if (emailStatus === 'sent' || emailStatus === 'simulated') {
      const { error: cooldownUpdateErr } = await supabaseAdmin
        .from('orders')
        .update({ last_email_sent_at: new Date().toISOString() })
        .eq('id', order.id);

      if (cooldownUpdateErr) {
        logWarn(ctx, 'Non-blocking orders.last_email_sent_at update warning', {
          dbCode: cooldownUpdateErr.code,
          dbMessage: cooldownUpdateErr.message,
        });
      }
    }

    return jsonResponse(
      {
        success: emailStatus !== 'failed',
        orderId,
        recipient: targetEmail,
        status: emailStatus,
      },
      200,
    );
  } catch (err) {
    return toErrorResponse(err, ctx, responseHeaders);
  }
});
