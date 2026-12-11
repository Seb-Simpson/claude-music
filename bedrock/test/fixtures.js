import http from 'node:http';

const story = (port) => `<!doctype html><html><head><title>Bridge to close for repairs</title>
<meta property="article:published_time" content="2026-03-05T09:00:00Z"><meta property="og:site_name" content="Daily Example"></head>
<body><nav><a href="/login">Log in</a></nav><article><h1>Bridge to close for repairs</h1>
<p>The town bridge will shut next month while engineers replace the deck and strengthen the old supports underneath.</p>
<p>“We will close the bridge for six weeks,” said the mayor at a meeting on Tuesday evening in the town hall.</p>
<p>The repairs will cost 4.2 million pounds, according to the council report published last month.</p>
<p>Officials say 300 drivers use the bridge every single day during the busy morning rush hour.</p>
<p>See the <a href="http://127.0.0.1:${port}/report">council report</a>, this <a href="http://127.0.0.1:${port}/blog">first reported here</a>
and <a href="http://127.0.0.1:${port}/minutes.pdf">the minutes (PDF)</a> and <a href="http://127.0.0.1:${port}/moved">a statement</a>.</p>
</article></body></html>`;

const report = `<!doctype html><html><head><title>Council report: Bridge repairs</title>
<meta name="date" content="2026-02-20"></head><body><main>
<p>The mayor told councillors: “We will close the bridge for six weeks,” while works are completed.</p>
<p>The council has approved repairs that will cost 4.2 million pounds in total over two financial years.</p>
</main></body></html>`;

const blog = `<!doctype html><html><head><title>Local blog &lt;script&gt;alert(1)&lt;/script&gt;</title>
<script type="application/ld+json">{"datePublished":"2026-03-01T08:00:00Z"}</script></head><body><article>
<p>The town bridge will shut next month while engineers replace the deck and strengthen the old supports underneath.</p>
<p>The repairs will cost 4.2 million pounds, according to the council report published last month.</p>
<p>Officials say 300 drivers use the bridge every single day during the busy morning rush hour.</p>
</article></body></html>`;

export function startFixtures() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const port = server.address().port;
      const html = (b) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(b); };
      switch (req.url) {
        case '/story': return html(story(port));
        case '/report': return html(report);
        case '/blog': return html(blog);
        case '/minutes.pdf': res.writeHead(200, { 'content-type': 'application/pdf' }); return res.end('%PDF-1.4');
        case '/moved': res.writeHead(302, { location: `http://127.0.0.2:${port}/secret` }); return res.end();
        case '/big': res.writeHead(200, { 'content-type': 'text/html' }); return res.end('x'.repeat(5000));
        case '/plain': res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('Plain note\nSee https://example.org/a for more.');
        default: res.writeHead(404, { 'content-type': 'text/html' }); return res.end('nope');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

// Lets tests reach the fixture server on 127.0.0.1 while everything else stays blocked.
export const testFetch = { ports: null, addressPolicy: (ip) => ip === '127.0.0.1', timeoutMs: 3000, maxBytes: 4000, maxRedirects: 3, userAgent: 'test' };
