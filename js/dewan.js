/* dewan.js — diperbarui dengan sinkronisasi Supabase */
(() => {
    'use strict';
    const S = ATSC_AUTH.require('dewan');
    if (!S) return;
    const n = S.arena,
        by = S.name,
        $ = UI.$,
        esc = UI.esc,
        low = BAGAN.low;
    UI.topbar({ title: 'DEWAN PERTANDINGAN', session: S });
    $('liveLink').href = 'live-score.html?arena=' + n;

    function showTab(t) {
        document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
        document.querySelectorAll('.pane').forEach(p => p.hidden = p.id !== 'pane-' + t);
    }
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
    let autoDq = '',
        lastUid = '',
        correcting = false,
        filter = 'semua',
        editSig = '',
        pickKey = '',
        editKey = '',
        bgKey = '';
    let currentSupabaseData = null; // Menyimpan state aktif dari Supabase

    // Fungsi helper untuk mengambil data arena dari Supabase berdasarkan ID aktif
    async function loadArenaFromSupabase(idPartai) {
        const { data, error } = await window.dbSupabase
            .from('arena_state')
            .select('data')
            .eq('id', idPartai)
            .single();

        if (error) {
            console.error('Gagal memuat data arena:', error.message);
            return null;
        }
        return data ? data.data : null;
    }

    // Fungsi helper untuk menyimpan update Dewan ke Supabase
    async function saveArenaToSupabase(idPartai, updatedData) {
        const { error } = await window.dbSupabase
            .from('arena_state')
            .upsert([
                { id: idPartai, data: updatedData }
            ]);

        if (error) {
            console.error('Gagal menyimpan ke Supabase:', error.message);
            UI.toast('Gagal menyinkronkan data ke server.', 'err');
        }
    }

    const guard = () => { if (!ATSC_AUTH.can('dewan', n)) { UI.toast('Aksi ditolak: sesi bukan Dewan arena ini.', 'err'); return false; } return true; };
    const report = r => {
        if (r && r.msg) UI.toast(r.msg, r.ok ? 'ok' : 'err');
        render();
    };

    // ... (Sisa fungsi UI card dan form tetap berjalan, pastikan memanggil saveArenaToSupabase saat aksi Dewan dijalankan)

    // Contoh listener Real-time di Dewan agar otomatis terpantau perubahan dari Juri
    function subscribeRealtime(idPartai) {
        window.dbSupabase
            .channel(`dewan-arena-${n}`)
            .on(
                'postgres_changes', {
                    event: '*',
                    schema: 'public',
                    table: 'arena_state',
                    filter: `id=eq.${idPartai}`
                },
                (payload) => {
                    if (payload.new && payload.new.data) {
                        currentSupabaseData = payload.new.data;
                        renderMonitor(currentSupabaseData, ATSC.load());
                    }
                }
            )
            .subscribe();
    }

    // (Sesuaikan pemanggilan render dengan data dari Supabase)
    async function render() {
        // Ambil ID partai aktif saat ini di arena n
        // ... (sesuaikan dengan state partai yang sedang dipilih di dewan)
    }
    showTab('monitor');
    UI.every(render, 500);
})();