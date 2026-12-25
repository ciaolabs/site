const fallbackHosts = new Map([
  ['ciaobang.com', 'ciaobang.pages.dev'],
  ['www.ciaobang.com', 'ciaobang.pages.dev'],
  ['platform.ciaobang.com', 'platform.ciaobang.pages.dev'],
]);
const originFetch = Object.freeze({ redirect: 'manual' });
const platformFetch = Object.freeze({ redirect: 'manual', cache: 'no-store' });

function redirectToPages(url, fallbackHost) {
  url.protocol = 'https:';
  url.hostname = fallbackHost;
  url.port = '';
  return new Response(null, {
    status: 302,
    headers: { Location: url.href, 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const fallbackHost = fallbackHosts.get(url.hostname);
    if (!fallbackHost) {
      return new Response('Not found', { status: 404 });
    }

    const isPlatform = url.hostname === 'platform.ciaobang.com';
    const options = isPlatform ? platformFetch : originFetch;
    const platformSessionRequest = isPlatform && (
      url.pathname === '/callback' || url.pathname === '/api' || url.pathname.startsWith('/api/')
    );
    if (platformSessionRequest || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return fetch(request, options);
    }

    try {
      const response = await fetch(request, options);
      if (response.status >= 500) return redirectToPages(url, fallbackHost);
      if (response.status !== 404) return response;

      // GitHub Pages also returns 404 when an entire custom-domain site is offline.
      const homepage = await fetch(new URL('/', url), { ...options, method: 'HEAD' });
      if (homepage.status === 404 || homepage.status >= 500) return redirectToPages(url, fallbackHost);
      return response;
    } catch {
      return redirectToPages(url, fallbackHost);
    }
  },
};
