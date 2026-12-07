import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_PROXY_HOSTS = new Set<string>([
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

function isAllowedTarget(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_PROXY_HOSTS.has(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchWithAllowlistedRedirects(initialUrl: URL, extraHeaders?: Record<string, string>): Promise<{
  status: number;
  contentType: string;
  body: string;
  finalUrl: string;
}> {
  let current = initialUrl;
  for (let hop = 0; hop < 5; hop++) {
    const isNominatim = current.hostname.toLowerCase() === 'nominatim.openstreetmap.org';
    const headers: Record<string, string> = isNominatim
      ? {
          'User-Agent': 'CheckFirstUKJobFinder/1.2',
          Accept: 'application/json',
          'Accept-Language': 'en-GB,en;q=0.9',
        }
      : {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-GB,en;q=0.9',
          Referer: `${current.origin}/`,
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'same-origin',
          ...(extraHeaders || {}),
        };

    const res = await fetch(current.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(14000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) break;
      const nextUrl = isAllowedTarget(new URL(loc, current).toString());
      if (!nextUrl) {
        return {
          status: 403,
          contentType: 'text/plain; charset=utf-8',
          body: 'Blocked redirect outside allowed UK job board hosts',
          finalUrl: current.toString(),
        };
      }
      current = nextUrl;
      continue;
    }

    const body = await res.text();
    const contentType = res.headers.get('content-type') || 'text/plain; charset=utf-8';
    return { status: res.status, contentType, body, finalUrl: current.toString() };
  }

  return {
    status: 502,
    contentType: 'text/plain; charset=utf-8',
    body: 'Too many redirects from upstream host',
    finalUrl: current.toString(),
  };
}

export async function createApp(httpServer?: http.Server): Promise<express.Express> {
  const app = express();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const target = isAllowedTarget(rawUrl);
    if (!target) {
      res.status(400).send('Invalid or disallowed target URL');
      return;
    }
    // Reed's API needs Basic auth, which only a server can add: the browser is blocked by Reed's
    // 405 preflight. The key arrives as a request header, is used once, and is never logged.
    const reedKey = typeof req.headers['x-reed-key'] === 'string' ? req.headers['x-reed-key'].trim() : '';
    const isReedApi = target.hostname.toLowerCase() === 'www.reed.co.uk' && target.pathname.startsWith('/api/');
    const extra = reedKey && isReedApi
      ? { Authorization: `Basic ${Buffer.from(`${reedKey}:`).toString('base64')}`, Accept: 'application/json' }
      : undefined;
    try {
      const result = await fetchWithAllowlistedRedirects(target, extra);
      res.status(result.status);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Proxy-Final-Url', result.finalUrl);
      res.type(result.contentType.includes('xml') ? 'application/xml' : 'text/plain');
      res.send(result.body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream fetch failed';
      res.status(502).send(msg);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        ...(httpServer ? { ws: { server: httpServer } } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const httpServer = http.createServer();
  createApp(httpServer).then((app) => {
    httpServer.on('request', app);
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`CheckFirst server listening on http://0.0.0.0:${port}`);
    });
  });
}
