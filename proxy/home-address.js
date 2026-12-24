import dns from 'dns/promises';
import net from 'net';

const home = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]) {
    home.addSubnet(a, p, 'ipv4');
}
for (const [a, p] of [['::', 127], ['fc00::', 7], ['fe80::', 10]]) home.addSubnet(a, p, 'ipv6');

function isHomeIp(ip) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (mapped) return home.check(mapped[1], 'ipv4');
    return home.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
}

/**
 * True when a stream address points inside the house. The proxy has no login (the TVs can't sign in),
 * so it must never fetch home pages for whoever asks. A name that doesn't resolve is left to the fetch to fail.
 */
export async function pointsHome(url) {
    let host;
    try {
        const parsed = new URL(url);
        if (!/^https?:$/.test(parsed.protocol)) return true;
        // The server's own feed watcher (roku-watch.py) plays a two-second test stream from a random port
        if (/^\/\d{10}\/(index\.m3u8|test\.ts|player\.html)?$/.test(parsed.pathname) && !parsed.search) return false;
        host = parsed.hostname.replace(/^\[|\]$/g, '');
    } catch {
        return true;
    }
    if (net.isIP(host)) return isHomeIp(host);
    try {
        return (await dns.lookup(host, { all: true })).some((x) => isHomeIp(x.address));
    } catch {
        return false;
    }
}
