/* supabase-sync.js — sinkronisasi localStorage "atsc4.*" <-> Supabase tabel "kv" (k, v).
   Tidak ada location.reload() saat data baru masuk (halaman sudah polling sendiri).
   State utama dipecah per bagian (nilai tiap juri terpisah) supaya tidak saling menimpa.
   Butuh: js/supabase-client.js yang mengisi window.dbSupabase. */
(function() {
    const db = window.dbSupabase;
    if (!db) { console.warn('[sync] window.dbSupabase tidak ada — cek js/supabase-client.js'); return; }

    const PREFIX = 'atsc4.',
        STATE_KEY = 'atsc4.state.v4',
        SP = 'state/',
        KP = 'kv/';
    const proto = Storage.prototype,
        rawSet = proto.setItem,
        rawRemove = proto.removeItem;
    let ready = false,
        applying = false,
        last = {};
    let q = Promise.resolve(); // antrean supaya urutan tulis/hapus terjaga
    const recent = {}; // nilai yang baru kita kirim, untuk mengabaikan gema lama dari Supabase
    const enqueue = fn => { q = q.then(fn).catch(e => console.error('[sync]', e)); };
    const check = r => { if (r && r.error) console.error('[sync] Supabase:', r.error.message); };

    /* ---- pecah / gabung state ---- */
    function split(o) {
        const u = {};
        Object.keys(o).forEach(k => { if (k !== 'arenas') u['g_' + k] = JSON.stringify(o[k]); });
        Object.keys(o.arenas || {}).forEach(n => {
            const a = o.arenas[n];
            Object.keys(a).forEach(f => {
                if (f === 'scores') Object.keys(a.scores).forEach(j => { if (a.scores[j]) u['a' + n + '_s' + j] = JSON.stringify(a.scores[j]); });
                else u['a' + n + '_f_' + f] = JSON.stringify(a[f]);
            });
        });
        return u;
    }

    function join(u) {
        const o = { arenas: {} };
        Object.keys(u).forEach(name => {
            const v = JSON.parse(u[name]);
            let m;
            if ((m = /^g_(.+)$/.exec(name))) o[m[1]] = v;
            else if ((m = /^a(\d+)_s(\d+)$/.exec(name))) {
                const a = o.arenas[m[1]] = o.arenas[m[1]] || {};
                (a.scores = a.scores || {})[m[2]] = v;
            } else if ((m = /^a(\d+)_f_(.+)$/.exec(name))) {
                (o.arenas[m[1]] = o.arenas[m[1]] || {})[m[2]] = v;
            }
        });
        return o;
    }
    const localUnits = () => { try { const r = localStorage.getItem(STATE_KEY); return r ? split(JSON.parse(r)) : {}; } catch (e) { return {}; } };

    function writeLocalState(u) {
        let val;
        try { val = JSON.stringify(join(u)); } catch (e) { console.error('[sync] data state rusak, dilewati', e); return false; }
        const old = localStorage.getItem(STATE_KEY);
        if (old === val) return false;
        applying = true;
        try { rawSet.call(localStorage, STATE_KEY, val); } finally { applying = false; }
        window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY, oldValue: old, newValue: val, storageArea: localStorage, url: location.href }));
        return true;
    }

    function applyKv(key, v) {
        const old = localStorage.getItem(key);
        if (old === v) return false;
        applying = true;
        try { rawSet.call(localStorage, key, v); } finally { applying = false; }
        window.dispatchEvent(new StorageEvent('storage', { key: key, oldValue: old, newValue: v, storageArea: localStorage, url: location.href }));
        return true;
    }
    const send = rows => { if (rows.length) enqueue(() => db.from('kv').upsert(rows).then(check)); };

    /* ---- tulis lokal -> Supabase ---- */
    proto.setItem = function(k, v) {
        rawSet.apply(this, arguments);
        if (!ready || applying || this !== window.localStorage || String(k).indexOf(PREFIX) !== 0) return;
        k = String(k);
        if (k === STATE_KEY) {
            let cur;
            try { cur = split(JSON.parse(v)); } catch (e) { return; }
            const rows = [];
            Object.keys(cur).forEach(n => {
                if (cur[n] !== last[n]) {
                    last[n] = cur[n];
                    (recent[n] = (recent[n] || []).filter(x => Date.now() - x.t < 15000)).push({ v: cur[n], t: Date.now() });
                    rows.push({ k: SP + n, v: cur[n] });
                }
            });
            send(rows);
        } else { const kk = KP + k; (recent[kk] = (recent[kk] || []).filter(x => Date.now() - x.t < 15000)).push({ v: String(v), t: Date.now() }); send([{ k: kk, v: String(v) }]); }
    };
    proto.removeItem = function(k) {
        rawRemove.apply(this, arguments);
        if (!ready || applying || this !== window.localStorage || String(k).indexOf(PREFIX) !== 0) return;
        k = String(k);
        if (k === STATE_KEY) {
            last = {};
            enqueue(() => db.from('kv').delete().like('k', SP + '%').then(check));
        } else enqueue(() => db.from('kv').delete().eq('k', KP + k).then(check));
    };

    /* ---- terima Supabase -> lokal ---- */
    function onRow(row) {
        if (!row || typeof row.k !== 'string') return;
        if (row.k.indexOf(SP) === 0) {
            const name = row.k.slice(SP.length);
            if (last[name] === row.v) return; // gema dari tulisan sendiri
            if ((recent[name] || []).some(x => x.v === row.v && Date.now() - x.t < 15000)) return; // gema lama dari tap cepat
            last[name] = row.v;
            const u = localUnits();
            u[name] = row.v;
            writeLocalState(u);
        } else if (row.k.indexOf(KP) === 0) { if ((recent[row.k] || []).some(x => x.v === row.v && Date.now() - x.t < 15000)) return; applyKv(row.k.slice(KP.length), row.v); }
    }

    function onDelete(row) {
        if (!row || typeof row.k !== 'string') return;
        if (row.k.indexOf(SP) === 0) { delete last[row.k.slice(SP.length)]; return; }
        if (row.k.indexOf(KP) === 0) { applying = true; try { rawRemove.call(localStorage, row.k.slice(KP.length)); } finally { applying = false; } }
    }

    /* ---- sinkron awal ---- */
    db.from('kv').select('k,v').then(res => {
        if (res.error) { console.error('[sync] gagal baca tabel kv (tabel belum dibuat / RLS?):', res.error.message); return; }
        const rows = res.data || [],
            st = rows.filter(r => r.k.indexOf(SP) === 0),
            kv = rows.filter(r => r.k.indexOf(KP) === 0);
        let changed = false;
        if (st.length) { // server sudah ada isinya -> server menang
            const u = {};
            st.forEach(r => {
                const n = r.k.slice(SP.length);
                u[n] = r.v;
                last[n] = r.v;
            });
            changed = writeLocalState(u) || changed;
        } else { // server kosong -> unggah data perangkat ini
            const u = localUnits(),
                up = [];
            Object.keys(u).forEach(n => {
                last[n] = u[n];
                up.push({ k: SP + n, v: u[n] });
            });
            send(up);
        }
        if (kv.length) kv.forEach(r => { if (applyKv(r.k.slice(KP.length), r.v)) changed = true; });
        else send(Object.keys(localStorage).filter(k => k.indexOf(PREFIX) === 0 && k !== STATE_KEY).map(k => ({ k: KP + k, v: localStorage.getItem(k) })));
        ready = true;

        db.channel('atsc-kv')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'kv' }, p => {
                if (p.eventType === 'DELETE') onDelete(p.old);
                else onRow(p.new);
            })
            .subscribe(status => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.error('[sync] Realtime gagal. Jalankan: alter publication supabase_realtime add table kv;'); });

        if (changed && !sessionStorage.getItem('sbsync_once')) {
            sessionStorage.setItem('sbsync_once', '1');
            location.reload();
        } // sekali saja saat pertama buka
    }).catch(e => console.error('[sync] gagal terhubung ke Supabase', e));
})();