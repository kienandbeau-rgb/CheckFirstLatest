/**
 * CheckFirst Cloudflare proxy worker.
 *
 * Replace the entire code in the Cloudflare dashboard
 * (Workers & Pages > checkfirst-proxy > Edit code) with this file and click Deploy.
 *
 * Allowlist mirrors server.ts ALLOWED_PROXY_HOSTS.
 */

const ALLOWED_HOSTS = new Set([
  'www.jobs.nhs.uk',
  'beta.jobs.nhs.uk',
  'www.reed.co.uk',
  'www.jobs.service.gov.uk',
  'www.gov.uk',
  'www.cv-library.co.uk',
  'www.totaljobs.com',
  'www.jobsite.co.uk',
  'www.charityjob.co.uk',
  'www.civilservicejobs.service.gov.uk',
  'uk.indeed.com',
  'api.postcodes.io',
  'nominatim.openstreetmap.org',
]);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'GET') {
      return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
    }

    const reqUrl = new URL(request.url);
    const targetRaw = (reqUrl.searchParams.get('url') || '').trim();
    if (!targetRaw) {
      return new Response('Missing ?url= parameter', { status: 400, headers: CORS_HEADERS });
    }

    let target;
    try {
      target = new URL(targetRaw);
    } catch {
      return new Response('Invalid target URL', { status: 400, headers: CORS_HEADERS });
    }
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname.toLowerCase())) {
      return new Response('Invalid or disallowed target URL', { status: 400, headers: CORS_HEADERS });
    }

    try {
      let current = target;
      for (let hop = 0; hop < 5; hop++) {
        const upstream = await fetch(current.toString(), {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-GB,en;q=0.9',
            Referer: `${current.origin}/`,
          },
          cf: { cacheTtl: 0, cacheEverything: false },
        });

        if (upstream.status >= 300 && upstream.status < 400) {
          const loc = upstream.headers.get('location');
          if (!loc) break;
          let nextUrl;
          try {
            nextUrl = new URL(loc, current);
          } catch {
            nextUrl = null;
          }
          if (!nextUrl || nextUrl.protocol !== 'https:' || !ALLOWED_HOSTS.has(nextUrl.hostname.toLowerCase())) {
            return new Response('Blocked redirect outside allowed UK job board hosts', {
              status: 403,
              headers: CORS_HEADERS,
            });
          }
          current = nextUrl;
          continue;
        }

        const body = await upstream.text();
        return new Response(body, {
          status: upstream.status,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': upstream.headers.get('content-type') || 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Proxy-Final-Url': current.toString(),
          },
        });
      }

      return new Response('Too many redirects from upstream host', {
        status: 502,
        headers: CORS_HEADERS,
      });
    } catch (err) {
      return new Response(`Upstream fetch failed: ${err && err.message ? err.message : 'unknown'}`, {
        status: 502,
        headers: CORS_HEADERS,
      });
    }
  },
};
