const pagesOrigin = 'https://platform.ciaobang.pages.dev';
const vercelOrigin = 'https://ciao-platform.vercel.app';
const primaryOrigin = 'https://platform.ciaobang.com';

function upstreamRequest(request, url) {
  const upstream = new Request(`${vercelOrigin}${url.pathname}${url.search}`, request);
  const headers = upstream.headers;
  headers.delete('host');
  headers.delete('forwarded');
  headers.delete('x-forwarded-host');
  headers.set('x-ciao-pages-origin', pagesOrigin);

  // Keep Next.js's same-origin checks valid for form posts and server actions.
  if (headers.get('origin') === pagesOrigin) headers.set('origin', vercelOrigin);
  const referer = headers.get('referer');
  if (referer?.startsWith(`${pagesOrigin}/`)) {
    headers.set('referer', `${vercelOrigin}${referer.slice(pagesOrigin.length)}`);
  }
  return upstream;
}

function pagesResponse(response, url) {
  const headers = new Headers(response.headers);
  const location = headers.get('location');
  if (location) {
    const destination = new URL(location, `${vercelOrigin}${url.pathname}${url.search}`);
    if (destination.origin === vercelOrigin || destination.origin === primaryOrigin) {
      headers.set('location', `${pagesOrigin}${destination.pathname}${destination.search}${destination.hash}`);
    }
  }

  // The upstream may use Domain=.ciaobang.com. Keep the cookie flags and values
  // and scope each cookie to the Pages host that initiated the request.
  headers.delete('set-cookie');
  const cookies = response.headers.getAll?.('Set-Cookie') ?? response.headers.getSetCookie();
  for (const cookie of cookies) {
    headers.append('set-cookie', cookie.replace(/;\s*domain\s*=[^;]*/gi, ''));
  }
  headers.set('cache-control', 'private, no-store');
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== pagesOrigin) return new Response('Not found', { status: 404 });

    const origin = request.headers.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && origin && origin !== pagesOrigin) {
      return new Response('Forbidden', { status: 403 });
    }

    try {
      const response = await fetch(upstreamRequest(request, url), { redirect: 'manual', cache: 'no-store' });
      return pagesResponse(response, url);
    } catch {
      return new Response('La piattaforma è temporaneamente non disponibile.', {
        status: 502,
        headers: { 'cache-control': 'no-store' },
      });
    }
  },
};
