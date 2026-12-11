// Decides whether an IP address is safe for the fetcher to connect to.
// Anything private, loopback, link-local, reserved or otherwise non-routable is refused (SSRF defence).
import net from 'node:net';

const V4_BLOCKED = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];

const v4ToInt = (ip) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
const inV4 = (ip, [base, bits]) => bits === 0 || ((v4ToInt(ip) ^ v4ToInt(base)) >>> (32 - bits)) === 0;

function expandV6(ip) {
  let s = ip.toLowerCase().split('%')[0];
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]);
    s = s.slice(0, -v4[1].length) + ((n >>> 16).toString(16)) + ':' + ((n & 0xffff).toString(16));
  }
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail !== '' ? tail.split(':') : [];
  const fill = s.includes('::') ? Array(8 - h.length - t.length).fill('0') : [];
  return [...h, ...fill, ...t].map((x) => parseInt(x || '0', 16));
}

function isPublicV4(ip) {
  return !V4_BLOCKED.some((r) => inV4(ip, r));
}

function isPublicV6(ip) {
  const w = expandV6(ip);
  if (w.length !== 8 || w.some((x) => Number.isNaN(x))) return false;
  const embedded = () => `${w[6] >> 8}.${w[6] & 255}.${w[7] >> 8}.${w[7] & 255}`;
  if (w.slice(0, 5).every((x) => x === 0) && (w[5] === 0xffff || w[5] === 0)) {
    return w[5] === 0 && w[6] === 0 && w[7] <= 1 ? false : isPublicV4(embedded()); // ::, ::1, ::ffff:a.b.c.d
  }
  if (w[0] === 0x64 && w[1] === 0xff9b) return isPublicV4(embedded()); // NAT64
  if (w[0] === 0x2002) return false;               // 6to4 can tunnel to private v4
  if ((w[0] & 0xfe00) === 0xfc00) return false;    // unique local fc00::/7
  if ((w[0] & 0xffc0) === 0xfe80) return false;    // link-local
  if ((w[0] & 0xff00) === 0xff00) return false;    // multicast
  if (w[0] === 0x2001 && w[1] === 0x0db8) return false; // documentation
  if (w[0] === 0x2001 && w[1] < 0x200) return false;    // Teredo and other special-purpose
  return (w[0] & 0xe000) === 0x2000;               // only global unicast 2000::/3
}

export function isPublicIp(ip) {
  const v = net.isIP(ip);
  if (v === 4) return isPublicV4(ip);
  if (v === 6) return isPublicV6(ip);
  return false;
}
