// Gerbang login untuk seluruh web. Dicek di server Vercel.
// Username & sandi TIDAK ditulis di sini, tapi di Vercel -> Settings -> Environment Variables:
//   SITE_USER  dan  SITE_PASS
// Setelah login benar, perangkat diingat selama HARI hari (tidak diminta login lagi).
import { next } from '@vercel/functions';
import { timingSafeEqual, createHmac } from 'node:crypto';

const HARI = 0.5; // berapa hari cookie berlaku (0.5 = 12 jam)
const COOKIE = 'atsc_gate';

// Halaman yang boleh dibuka TANPA login (kosongkan kalau semua harus login).
// Contoh: ['/live-score.html', '/live-score-seni.html']
const TERBUKA = [];

const sama = (a, b) => {
    const x = Buffer.from(String(a)),
        y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
};
const tanda = (exp, U, P) => createHmac('sha256', P + '|' + U).update(String(exp)).digest('hex');

const cookieValid = (request, U, P) => {
    const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=(\\d+)\\.([a-f0-9]{64})'));
    if (!m) return false;
    return Number(m[1]) > Date.now() && sama(m[2], tanda(m[1], U, P));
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

    // 1) sudah pernah login: cookie masih berlaku
    if (cookieValid(request, U, P)) return next();

    // 2) login lewat kotak browser -> simpan cookie
    const h = request.headers.get('authorization') || '';
    if (h.startsWith('Basic ')) {
        let dec = '';
        try { dec = Buffer.from(h.slice(6), 'base64').toString('utf8'); } catch (e) {}
        const i = dec.indexOf(':');
        if (i > -1 && sama(dec.slice(0, i), U) && sama(dec.slice(i + 1), P)) {
            const exp = Date.now() + HARI * 864e5;
            return next({
                headers: { 'Set-Cookie': `${COOKIE}=${exp}.${tanda(exp, U, P)}; Path=/; HttpOnly; Secure; SameSite=Lax` }
            });
        }
    }
    return minta();
}

export const config = { runtime: 'nodejs' };