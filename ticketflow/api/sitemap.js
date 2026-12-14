// Vercel Serverless Function: Dynamic XML Sitemap for https://boletocoqueto.com/sitemap.xml
// Lists core public routes + all published events from Supabase (paginated) with real lastmod dates.

const { applyVersionAndRateLimit } = require('./_api-utils');

const SITE_URL = 'https://boletocoqueto.com';
const PAGE_SIZE = 500;
const MAX_PAGES = 10; // Safety ceiling: up to 5,000 events per sitemap request
const DEFAULT_SUPABASE_URL = 'https://kevgwhiosnyemaftbjqs.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtldmd3aGlvc255ZW1hZnRianFzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3NDIwODYsImV4cCI6MjEwNDMxODA4Nn0.Zw1oMWKyhqJ9AUm6k14-KVX0O1O96loBIskGbxfdnG0';

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(value, fallback) {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toISOString().split('T')[0];
}

async function fetchWithTimeoutAndRetry(
  url,
  options = {},
  { timeoutMs = 6000, maxRetries = 2, baseDelayMs = 250 } = {},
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
        console.warn('[sitemap] Retrying Supabase fetch after 5xx', {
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
        console.warn('[sitemap] Retrying Supabase fetch after network/timeout error', {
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

module.exports = async function handler(req, res) {
  if (!applyVersionAndRateLimit(req, res, { endpoint: 'sitemap', maxRequests: 60, windowMs: 60_000 })) {
    return;
  }

  const today = new Date().toISOString().split('T')[0];

  const staticEntries = [
    { loc: `${SITE_URL}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${SITE_URL}/search`, lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE_URL}/vender`, lastmod: today, changefreq: 'weekly', priority: '0.85' },
    { loc: `${SITE_URL}/privacy`, lastmod: '2026-12-06', changefreq: 'monthly', priority: '0.4' },
  ];

  const eventEntries = [];

  try {
    const supabaseUrl =
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      DEFAULT_SUPABASE_ANON_KEY;

    const baseRestUrl = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/events?status=eq.published&select=id,updated_at,created_at,event_date&order=event_date.asc`;

    for (let page = 0; page < MAX_PAGES; page++) {
      const offset = page * PAGE_SIZE;
      const endpoint = `${baseRestUrl}&limit=${PAGE_SIZE}&offset=${offset}`;
      const response = await fetchWithTimeoutAndRetry(
        endpoint,
        {
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Accept: 'application/json',
          },
        },
        { timeoutMs: 6000, maxRetries: 2 },
      );

      if (!response.ok) {
        console.warn('[sitemap] Supabase returned non-OK response; stopping pagination', {
          status: response.status,
          page: page + 1,
        });
        break;
      }

      const rows = await response.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        break;
      }

      for (const ev of rows) {
        if (!ev?.id) continue;
        eventEntries.push({
          loc: `${SITE_URL}/events/${encodeURIComponent(ev.id)}`,
          lastmod: toIsoDate(ev.updated_at || ev.created_at, today),
          changefreq: 'daily',
          priority: '0.8',
        });
      }

      if (rows.length < PAGE_SIZE) {
        break;
      }
    }
  } catch (err) {
    console.warn('[sitemap] Dynamic sitemap Supabase fetch fallback', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const allUrls = [...staticEntries, ...eventEntries];
  const xmlItems = allUrls
    .map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>
  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlItems}
</urlset>
`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(xml);
};
