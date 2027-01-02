/**
 * Checks that the shared browser refuses downloads, on a local page only:
 * a direct download, one from a pop-up window, and one in a separate browser context.
 * HOME is a temporary folder, so nothing can reach the real Downloads folder.
 * CONTROL=1 lets downloads through first, to show the page really triggers them.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { launchBrowser } from '../src/puppeteer-config.js';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'no-downloads-'));
fs.mkdirSync(path.join(home, 'Downloads'));
const control = process.env.CONTROL === '1';
const requested = new Set();

const server = http.createServer((req, res) => {
    if (req.url.startsWith('/file')) {
        requested.add(req.url);
        res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${req.url.slice(1)}.bin"`,
        });
        return res.end('test');
    }
    const script = {
        '/opener': "window.open('/popup')",
        '/popup': "location.href = '/file-popup'",
        '/direct': "location.href = '/file-direct'",
        '/context': "window.open('/file-context')",
    }[req.url];
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<h1>${req.url}</h1><script>${script || ''}</script>`);
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await launchBrowser({
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') },
    args: ['--disable-popup-blocking'],
});
let ok = false;
try {
    if (control) {
        const session = await browser.target().createCDPSession();
        await session.send('Browser.setDownloadBehavior', {
            behavior: 'allow',
            downloadPath: path.join(home, 'Downloads'),
        });
    }
    const context = await browser.createBrowserContext();
    for (const [owner, url] of [[browser, '/direct'], [browser, '/opener'], [context, '/context']]) {
        const page = await owner.newPage();
        await page.goto(base + url).catch(() => {});
    }
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const files = fs.readdirSync(path.join(home, 'Downloads'));
    console.log(`Downloads tried: ${[...requested].sort().join(', ')}; files saved: ${files.length}`);
    ok = requested.size === 3 && (control ? files.length > 0 : files.length === 0);
} finally {
    await browser.close();
    server.close();
    fs.rmSync(home, { recursive: true, force: true });
}
console.log(ok ? 'OK' : 'FAIL');
process.exit(ok ? 0 : 1);
