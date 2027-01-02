/**
 * Preload for the scheduled feed run: node --import ./scripts/run-guard.mjs src/index.js
 * - only one run at a time: a second one writes one line and ends,
 * - a run over the time limit (RUN_LIMIT_MS, default 35 minutes) is ended together with its own Chrome.
 * The feed is uploaded at the very end of a run, so an ended run leaves the previous feed up.
 * It lives here, not in src/, because a change in src/ also rebuilds and restarts the stream proxy.
 */
import net from 'node:net';
import { isMainThread } from 'node:worker_threads';

const LIMIT_MS = Number(process.env.RUN_LIMIT_MS) || 35 * 60 * 1000;
const LOCK = process.env.RUN_LOCK_NAME || 'roku-feed-run';

/** A Linux abstract socket: the kernel frees it when the process ends in any way, so no stale lock. */
function acquireLock() {
    return new Promise((resolve, reject) => {
        const server = net.createServer((socket) => socket.destroy());
        server.once('error', (error) => (error.code === 'EADDRINUSE' ? resolve(false) : reject(error)));
        server.listen(`\0${LOCK}`, () => {
            server.unref();
            resolve(true);
        });
    });
}

if (isMainThread) {
    if (!(await acquireLock())) {
        console.log(`Run skipped, the previous one is still going: ${new Date().toLocaleString()}`);
        process.exit(0);
    }
    // process.exit() runs Puppeteer's own exit handler, which kills the Chrome process group it started.
    setTimeout(() => {
        console.log(
            `Run ended, over the ${LIMIT_MS / 60000} minute limit; the previous feed stays up: ${new Date().toLocaleString()}`
        );
        process.exit(124);
    }, LIMIT_MS).unref();
}
