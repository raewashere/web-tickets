// Vercel Serverless Function: Dynamic OpenGraph + Schema.org JSON-LD proxy
// for social/search crawlers (WhatsApp, Facebook, X, Telegram, Discord, Googlebot)
// hitting https://boletocoqueto.com/events/:id.
// Human browsers bypass this function and load the Angular SPA directly.

const SITE_URL = 'https://boletocoqueto.com';
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.jpg`;
const DEFAULT_SUPABASE_URL = 'https://kevgwhiosnyemaftbjqs.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtldmd3aGlvc255ZW1hZnRianFzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3NDIwODYsImV4cCI6MjEwNDMxODA4Nn0.Zw1oMWKyhqJ9AUm6k14-KVX0O1O96loBIskGbxfdnG0';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsUrl(url, fallback) {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch (err) {
    console.warn('[event-og] Invalid URL rejected by safeHttpsUrl', {
      reason: err instanceof Error ? err.message : String(err),
    });
  }
  return fallback;
}

async function fetchWithTimeoutAndRetry(
  url,
  options = {},
  { timeoutMs = 6000, maxRetries = 2, baseDelayMs = 250, context = {} } = {},
) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (response.status >= 500 && attempt < maxRetries) {
        await response.body?.cancel?.().catch(() => undefined);
        const delay = baseDelayMs * Math.pow(2, attempt);
        console.warn('[event-og] Retrying Supabase fetch after 5xx', {
          ...context,
          status: response.status,
          attempt: attempt + 1,
          delayMs: delay,
        });
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        console.warn('[event-og] Retrying Supabase fetch after network/timeout error', {
          ...context,
          attempt: attempt + 1,
          delayMs: delay,
          error: err instanceof Error ? err.message : String(err),
        });
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

function resolveSchemaType(eventTypeName) {
  const normalized = String(eventTypeName || '').toLowerCase();
  if (normalized.includes('comedia') || normalized.includes('stand')) return 'ComedyEvent';
  if (normalized.includes('teatro') || normalized.includes('escén')) return 'TheaterEvent';
  if (normalized.includes('festival')) return 'Festival';
  return 'MusicEvent';
}

function formatDateEsMx(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  });
}

function renderFallbackHtml(canonicalUrl) {
  const title = 'BoletoCoqueto — Tus Conciertos y Festivales Favoritos, Sin Intermediarios';
  const description =
    'Compra boletos oficiales directo de tus artistas favoritos en menos de un minuto y sin crear cuenta. Código QR al instante y $0 cargo oculto.';
  return `<!doctype html>
<html lang="es-MX">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="BoletoCoqueto" />
    <meta property="og:locale" content="es_MX" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${DEFAULT_OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${DEFAULT_OG_IMAGE}" />
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
      <a href="${escapeHtml(canonicalUrl)}">Ver en BoletoCoqueto</a>
    </main>
  </body>
</html>`;
}

const { applyVersionAndRateLimit } = require('./_api-utils');

module.exports = async function handler(req, res) {
  if (!applyVersionAndRateLimit(req, res, { endpoint: 'event-og', maxRequests: 120, windowMs: 60_000 })) {
    return;
  }

  const rawId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id || '';
  const eventId = String(rawId).trim();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'User-Agent');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');

  if (!UUID_RE.test(eventId)) {
    res.status(200).send(renderFallbackHtml(`${SITE_URL}/search`));
    return;
  }

  const canonicalUrl = `${SITE_URL}/events/${eventId}`;
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;

  try {
    const select = encodeURIComponent(
      'id,name,description,event_date,duration_minutes,flyer_url,address,status,created_at,artists(id,name,photo_url),venues(id,name,address),event_types(name),ticket_types(name,price,stock,sold,reserved,is_active),event_lineup(artist_name,role,sort_order)'
    );
    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/events?id=eq.${encodeURIComponent(eventId)}&status=eq.published&select=${select}&limit=1`;

    const response = await fetchWithTimeoutAndRetry(
      endpoint,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Accept: 'application/json',
        },
      },
      { timeoutMs: 6000, maxRetries: 2, context: { eventId } },
    );

    if (!response.ok) {
      console.warn('[event-og] Supabase returned non-OK response; serving fallback HTML', {
        eventId,
        status: response.status,
      });
      res.status(200).send(renderFallbackHtml(canonicalUrl));
      return;
    }

    const rows = await response.json();
    const ev = Array.isArray(rows) ? rows[0] : null;
    if (!ev) {
      res.status(200).send(renderFallbackHtml(canonicalUrl));
      return;
    }

    const venueName = ev.venues?.name || 'Recinto confirmado';
    const artistName = ev.artists?.name || 'BoletoCoqueto';
    const title = `${ev.name} en ${venueName} | BoletoCoqueto`;
    const activeTiers = (ev.ticket_types || []).filter((t) => t.is_active);
    const minPrice =
      activeTiers.length > 0 ? Math.min(...activeTiers.map((t) => Number(t.price || 0))) : null;
    const priceLabel =
      minPrice === null
        ? ''
        : minPrice === 0
          ? ' · Entrada Libre'
          : ` · Boletos desde $${minPrice.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN`;
    const dateLabel = formatDateEsMx(ev.event_date);
    const rawDesc =
      (ev.description && ev.description.trim()) ||
      `Compra tus boletos oficiales para ${ev.name} con ${artistName} en ${venueName}${dateLabel ? ` (${dateLabel})` : ''}${priceLabel}. $0 cargo oculto y QR al instante.`;
    const description = rawDesc.slice(0, 220);
    const ogImage = safeHttpsUrl(ev.flyer_url, DEFAULT_OG_IMAGE);

    // Build performers array deduplicating headliner + lineup
    const seenPerformers = new Set();
    const performers = [];
    if (ev.artists?.name) {
      seenPerformers.add(ev.artists.name.trim().toLowerCase());
      performers.push({
        '@type': 'PerformingGroup',
        name: ev.artists.name.trim(),
        ...(ev.artists.photo_url ? { image: safeHttpsUrl(ev.artists.photo_url, undefined) } : {}),
      });
    }
    const lineup = Array.isArray(ev.event_lineup)
      ? [...ev.event_lineup].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      : [];
    for (const item of lineup) {
      const name = String(item.artist_name || '').trim();
      if (!name || seenPerformers.has(name.toLowerCase())) continue;
      seenPerformers.add(name.toLowerCase());
      performers.push({ '@type': 'PerformingGroup', name });
    }

    const startDate = ev.event_date ? new Date(ev.event_date) : null;
    const durationMin = Number(ev.duration_minutes) > 0 ? Number(ev.duration_minutes) : 120;
    const endDateIso =
      startDate && !Number.isNaN(startDate.getTime())
        ? new Date(startDate.getTime() + durationMin * 60000).toISOString()
        : undefined;

    const offers = activeTiers.map((t) => {
      const available = Math.max(0, (t.stock || 0) - (t.sold || 0) - (t.reserved || 0));
      return {
        '@type': 'Offer',
        name: t.name,
        price: Number(t.price || 0).toFixed(2),
        priceCurrency: 'MXN',
        availability:
          available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
        url: canonicalUrl,
        ...(ev.created_at ? { validFrom: ev.created_at } : {}),
      };
    });

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': resolveSchemaType(ev.event_types?.name),
          name: ev.name,
          description,
          startDate: ev.event_date,
          ...(endDateIso ? { endDate: endDateIso } : {}),
          eventStatus:
            ev.status === 'cancelled'
              ? 'https://schema.org/EventCancelled'
              : 'https://schema.org/EventScheduled',
          eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
          image: [ogImage],
          url: canonicalUrl,
          location: {
            '@type': 'Place',
            name: venueName,
            address: {
              '@type': 'PostalAddress',
              streetAddress: ev.venues?.address || ev.address || venueName,
              addressCountry: 'MX',
            },
          },
          organizer: {
            '@type': 'Organization',
            name: 'BoletoCoqueto',
            url: SITE_URL,
          },
          ...(performers.length > 0 ? { performer: performers } : {}),
          ...(offers.length > 0 ? { offers } : {}),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Cartelera', item: `${SITE_URL}/search` },
            { '@type': 'ListItem', position: 3, name: ev.name, item: canonicalUrl },
          ],
        },
      ],
    };

    const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

    const html = `<!doctype html>
<html lang="es-MX">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="event" />
    <meta property="og:site_name" content="BoletoCoqueto" />
    <meta property="og:locale" content="es_MX" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
    <script type="application/ld+json">${safeJsonLd}</script>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(ev.name)}</h1>
      <p>${escapeHtml(artistName)} · ${escapeHtml(venueName)}${dateLabel ? ` · ${escapeHtml(dateLabel)}` : ''}</p>
      <p>${escapeHtml(description)}</p>
      <a href="${escapeHtml(canonicalUrl)}">Comprar boletos en BoletoCoqueto</a>
    </main>
  </body>
</html>`;

    res.status(200).send(html);
  } catch (err) {
    console.error('[event-og] Proxy error; serving fallback HTML', {
      eventId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(200).send(renderFallbackHtml(canonicalUrl));
  }
};
