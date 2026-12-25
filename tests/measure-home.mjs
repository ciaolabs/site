// Pass one or more local origins. Each navigation starts in a fresh context.
import { chromium } from 'playwright-core';

const origins = process.argv.slice(2);
if (!origins.length) throw new Error('Pass the URL(s) of the builds to measure.');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1440]) {
    const mobile = width === 390;
    for (let run = 1; run <= 5; run++) {
      for (const origin of origins) {
        const page = await browser.newPage({
          viewport: { width, height: mobile ? 844 : 900 },
          isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
        });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false, latency: 75, downloadThroughput: 500000, uploadThroughput: 250000,
        });
        let bytes = 0;
        cdp.on('Network.loadingFinished', event => { bytes += event.encodedDataLength; });
        await page.addInitScript(() => {
          window.lcp = 0;
          new PerformanceObserver(list => {
            window.lcp = list.getEntries().at(-1).startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });

          // Paint timing can report the heading behind the full-screen
          // overlay. Reset if the intro subsequently hides the text again.
          window.uncovered = 0;
          function sample() {
            const title = document.querySelector('h1 .js-wa');
            const cover = document.querySelector('.c--preloader-a');
            if (title?.getBoundingClientRect().height > 0 &&
                Number(getComputedStyle(title).opacity) >= 0.9 &&
                (!cover || cover.getBoundingClientRect().bottom <= 0)) {
              window.uncovered ||= performance.now();
            } else {
              window.uncovered = 0;
            }
            requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
        await page.goto(origin, { waitUntil: 'commit' });
        await page.waitForTimeout(6000);
        const metrics = await page.evaluate(() => ({
          lcp: Math.round(window.lcp),
          heading: window.uncovered && Math.round(Math.max(window.uncovered, window.lcp)),
          load: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
        }));
        if (!metrics.heading || !metrics.lcp || !metrics.load) throw new Error('Incomplete navigation');
        console.log(JSON.stringify({ origin, width, run, bytes, ...metrics }));
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
