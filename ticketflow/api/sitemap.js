// Vercel Serverless Function: Dynamic XML Sitemap for https://boletocoqueto.com/sitemap.xml
// Lists core public routes + all published events from Supabase with real lastmod dates.

const SITE_URL = 'https://boletocoqueto.com';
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

module.exports = async function handler(_req, res) {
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

    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/events?status=eq.published&select=id,updated_at,created_at,event_date&order=event_date.asc&limit=500`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        Accept: 'application/json',
      },
    });

    if (response.ok) {
      const rows = await response.json();
      if (Array.isArray(rows)) {
        for (const ev of rows) {
          if (!ev?.id) continue;
          eventEntries.push({
            loc: `${SITE_URL}/events/${encodeURIComponent(ev.id)}`,
            lastmod: toIsoDate(ev.updated_at || ev.created_at, today),
            changefreq: 'daily',
            priority: '0.8',
          });
        }
      }
    }
  } catch (err) {
    console.warn('Dynamic sitemap Supabase fetch fallback:', err);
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
