// Gerbang login untuk seluruh web (Basic Auth, dicek di server Vercel).
// Username & sandi TIDAK ditulis di sini, tapi di Vercel -> Settings -> Environment Variables:
//   SITE_USER  dan  SITE_PASS
import { next } from '@vercel/functions';
import { timingSafeEqual } from 'node:crypto';

// Halaman yang boleh dibuka TANPA login (kosongkan kalau semua harus login).
// Contoh kalau layar TV / penonton boleh tanpa login: ['/live-score.html', '/live-score-seni.html']
const TERBUKA = [];

const sama = (a, b) => {
    const x = Buffer.from(String(a)),
        y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
};

const minta = () => new Response('Login diperlukan', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="ATSC IV", charset="UTF-8"', 'Cache-Control': 'no-store' }
});

export default function middleware(request) {
    const path = new URL(request.url).pathname;
    if (TERBUKA.includes(path)) return next();

    const U = process.env.SITE_USER,
        P = process.env.SITE_PASS;
    if (!U || !P) {
        return new Response('SITE_USER / SITE_PASS belum diatur di Vercel.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const h = request.headers.get('authorization') || '';
    if (h.startsWith('Basic ')) {
        let dec = '';
        try { dec = Buffer.from(h.slice(6), 'base64').toString('utf8'); } catch (e) {}
        const i = dec.indexOf(':');
        if (i > -1 && sama(dec.slice(0, i), U) && sama(dec.slice(i + 1), P)) return next();
    }
    return minta();
}

export const config = { runtime: 'nodejs' };