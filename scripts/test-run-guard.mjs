/** Self-check for run-guard.mjs. No real Chrome: Puppeteer's launcher starts a `sleep` in its place. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const fakeRun = `
    import { launch } from '@puppeteer/browsers';
    const b = launch({ executablePath: '/bin/sleep', args: ['60'], detached: true });
    console.log(b.nodeProcess.pid);
    setInterval(() => {}, 1000);`;
const start = (limitMs) => {
    const child = spawn(
        process.execPath,
        ['--import', './scripts/run-guard.mjs', '--input-type=module', '-e', fakeRun],
        {
            cwd: root,
            stdio: ['ignore', 'pipe', 'inherit'],
            env: { ...process.env, RUN_LIMIT_MS: String(limitMs), RUN_LOCK_NAME: `roku-feed-test-${process.pid}` },
        }
    );
    child.text = '';
    child.stdout.on('data', (d) => (child.text += d));
    return child;
};
const alive = (pid) => {
    try { process.kill(pid, 0); return true; } catch { return false; }
};

const first = start(4000);
await once(first.stdout, 'data');
const browserPid = Number(first.text.trim());
assert.ok(alive(browserPid));

const second = start(4000);
assert.equal((await once(second, 'close'))[0], 0);
assert.match(second.text, /^Run skipped[^\n]*\n$/);
assert.ok(alive(browserPid), 'the first run is left alone');

assert.equal((await once(first, 'close'))[0], 124);
assert.match(first.text, /\nRun ended[^\n]*\n$/);
await new Promise((r) => setTimeout(r, 300));
assert.ok(!alive(browserPid), 'the browser is gone');

// The lock is free again, also after a hard kill.
const third = start(60000);
await once(third.stdout, 'data');
assert.match(third.text, /^\d+\n$/);
process.kill(Number(third.text.trim()), 'SIGKILL');
third.kill('SIGKILL');
await once(third, 'close');
const fourth = start(1000);
await once(fourth, 'close');
assert.match(fourth.text, /^\d+\nRun ended/);

console.log('run-guard self-check: ok');
