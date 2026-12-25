const fallbackHost = 'ciaobang.pages.dev';

function redirectToPages(url) {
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
    if (url.hostname !== 'ciaobang.com' && url.hostname !== 'www.ciaobang.com') {
      return new Response('Not found', { status: 404 });
    }

    const options = { redirect: 'manual' };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return fetch(request, options);
    }

    try {
      const response = await fetch(request, options);
      if (response.status >= 500) return redirectToPages(url);
      if (response.status !== 404) return response;

      // GitHub Pages also returns 404 when an entire custom-domain site is offline.
      const homepage = await fetch(new URL('/', url), { ...options, method: 'HEAD' });
      if (homepage.status === 404 || homepage.status >= 500) return redirectToPages(url);
      return response;
    } catch {
      return redirectToPages(url);
    }
  },
};
