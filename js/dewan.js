/* dewan.js — dasbor Dewan FIGHT: Monitor, Data Fighter, Data Riwayat, Bagan Fighter.
   Semua aksi hanya untuk arena pada sesi. Pemeriksaan sesi hanya demo; keamanan asli di backend PHP. */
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
        let autoDq = '',
            lastUid = '',
            correcting = false,
            filter = 'semua',
            editSig = '',
            pickKey = '',
            editKey = '',
            bgKey = '';

        const guard = () => { if (!ATSC_AUTH.can('dewan', n)) { UI.toast('Aksi ditolak: sesi bukan Dewan arena ini.', 'err'); return false; } return true; };
        const report = r => {
            if (r && r.msg) UI.toast(r.msg, r.ok ? 'ok' : 'err');
            render();
        };
        const showErr = (id, errs) => {
            const el = $(id);
            el.hidden = !errs || !errs.length;
            el.innerHTML = (errs || []).map(x => `<li>${esc(x)}</li>`).join('');
        };
        const dateStr = ts => ts ? new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
        const label = e => `P${e.partai}: ${e.red.nama} vs ${e.blue.nama} (${e.kategori} · ${e.kelas}${e.arena ? ' · Arena ' + e.arena : ''})`;

        function showTab(t) {
            document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
            document.querySelectorAll('.pane').forEach(p => p.hidden = p.id !== 'pane-' + t);
        }
        document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));

        /* ---------------- MONITOR ---------------- */
        function judgeCard(a, no) {
            const j = a.scores[no],
                m = a.match;
            const row = (l, f) => `<tr><th>${l}</th><td>${f(j.red)}</td><td>${f(j.blue)}</td></tr>`;
            return `<article class="card jcard"><h3>JURI ${no} <small>${esc(m ? m.juri[no - 1] : '')}</small></h3>
      <span class="badge" data-ok="${j.revision ? 1 : 0}">${j.revision ? 'Sudah Menilai' : 'Belum Menilai'}</span>
      <table><thead><tr><th></th><th class="r">Kuning</th><th class="b">Biru</th></tr></thead><tbody>
           ${ATSC.RULES.techButtons.map((b, i) => row(b.show, s => s.tech[i] + '×')).join('')}${row('nilai', s => ATSC_RESULTS.techOf(s))}${ATSC.RULES.penaltyBtns.map(b => row(b.label, s => b.key === 't' ? (ATSC_RESULTS.tc(s.t[b.idx]) ? ATSC_RESULTS.tc(s.t[b.idx]) * b.pts + ' (' + ATSC_RESULTS.tc(s.t[b.idx]) + '×)' : 0) : (s[b.key][b.idx] ? (b.pts || 'Ya') : 0))).join('')}</tbody></table>
      <small>Input terakhir: ${UI.fmtTime(j.submittedAt)}</small></article>`;
        }

        function renderMonitor(a, s) {
            const m = a.match,
                st = ATSC.effStatus(a);
            $('monNotice').hidden = !!m;
            const sEl = $('mStatus');
            UI.setText(sEl, ATSC.STATUS[st]);
            sEl.dataset.st = st;
            UI.setText($('mPartai'), m ? `· Partai ${m.nomor} · ${m.kategori} · ${m.kelas || ''}` : '');
            if (m) {
                const sc = ATSC_RESULTS.compute(a);
                const dq = ['red', 'blue'].filter(k => sc[k].dis).map(k => `${m[k].nama} (Sudut ${k === 'red' ? 'Kuning' : 'Biru'})`);
                const al = $('dqAlert');
                al.hidden = !dq.length;
                if (dq.length) al.textContent = '⚠ DISKUALIFIKASI: ' + dq.join(' & ') + ' — jeda/akhiri pertandingan, lalu tetapkan pemenang (lawan).';
                UI.setText($('mRedName'), m.red.nama);
                UI.setText($('mRedKont'), m.red.kontingen);
                UI.setText($('mBlueName'), m.blue.nama);
                UI.setText($('mBlueKont'), m.blue.kontingen);
                UI.setText($('mRedScore'), ATSC_RESULTS.fmtScore(sc.red.score));
                UI.setText($('mBlueScore'), ATSC_RESULTS.fmtScore(sc.blue.score));
                const multi = (a.rounds || []).length > 0,
                    fs0 = ATSC_RESULTS.fmtScore;
                UI.setText($('mRedTot'), multi ? 'Total semua babak: ' + fs0(sc.red.total) : '');
                UI.setText($('mBlueTot'), multi ? 'Total semua babak: ' + fs0(sc.blue.total) : '');
                UI.setText($('mBabak'), ATSC_TIMER.roundOf(a).label.toUpperCase());
                UI.setText($('mTimer'), ATSC_TIMER.fmt(ATSC_TIMER.remaining(a)));
            } else {
                $('dqAlert').hidden = true;
                ['mRedName', 'mBlueName'].forEach(i => UI.setText($(i), '—'));
                ['mRedKont', 'mBlueKont'].forEach(i => UI.setText($(i), ''));
                UI.setText($('mRedScore'), '0');
                UI.setText($('mBlueScore'), '0');
                UI.setText($('mRedTot'), '');
                UI.setText($('mBlueTot'), '');
                UI.setText($('mTimer'), '00:00');
                UI.setText($('mBabak'), 'BABAK');
            }
            const cfg = { siap: ['Mulai Pertandingan', 'start'], 'siap-babak': ['Mulai Babak', 'start'], berlangsung: ['Jeda Timer', 'pause'], dijeda: ['Lanjutkan Pertandingan', 'resume'] }[st];
            const mb = $('mainBtn');
            mb.disabled = !cfg;
            mb.dataset.act = cfg ? cfg[1] : '';
            UI.setText(mb, cfg ? cfg[0] : 'Mulai / Jeda');
            $('endBtn').disabled = !['berlangsung', 'dijeda', 'waktu-habis', 'siap-babak'].includes(st);
            $('resetBtn').disabled = !m || st === 'berlangsung';
            $('lepasBtn').disabled = !m || st !== 'siap';
            const locked = !m || a.timer.running || ['selesai', 'final'].includes(st);
            UI.setHTML($('roundList'), m ? ATSC.buildRounds(m).map((r, i) => `<button class="round-opt${i === m.roundIndex ? ' active' : ''}" data-round="${i}" ${locked ? 'disabled' : ''}><span class="dot"></span>${esc(r.label)} <small>${ATSC_TIMER.fmt(r.ms)}</small></button>`).join('') : '');
            let h = '';
            for (let i = 1; i <= ATSC.RULES.judgeCount; i++) h += judgeCard(a, i);
            UI.setHTML($('judgeCards'), h);

            const free = !m || st === 'final',
                akan0 = s.fightList.filter(e => e.status === 'akan' && (!e.arena || e.arena === n)),
                pq = low($('pickKelas').value.trim()), pk = low($('pickKat').value.trim()),
                akan = akan0.filter(e => (!pq || low(e.kelas).includes(pq)) && (!pk || low(e.kategori).includes(pk)));
            $('pickCard').hidden = !free;
            $('pickNone').hidden = akan.length > 0;
            UI.setText($('pickNone'), akan0.length ? 'Tidak ada partai "Akan bertanding" untuk kelas/kategori yang diisi di atas. Kosongkan kolomnya untuk melihat semua.' : 'Tidak ada partai "Akan bertanding". Tambahkan di Data Fighter (input keseluruhan: Partai Versus).');
            $('pickBtn').disabled = !akan.length;
            const key = akan.map(e => e.id + e.partai + e.red.nama + e.blue.nama).join(',');
            if (pickKey !== key) {
                const cur = $('pickSel').value;
                pickKey = key;
                $('pickSel').innerHTML = akan.map(e => `<option value="${esc(e.id)}">${esc(label(e))}</option>`).join('');
                if (akan.some(e => e.id === cur)) $('pickSel').value = cur;
            }
        }
        (() => { const K = 'atsc4.pickFilter'; try { const o = JSON.parse(localStorage.getItem(K) || '{}'); $('pickKelas').value = o.kelas || ''; $('pickKat').value = o.kat || ''; } catch (e) {}
            const save = () => { try { localStorage.setItem(K, JSON.stringify({ kelas: $('pickKelas').value, kat: $('pickKat').value })); } catch (e) {} };
            ['pickKelas', 'pickKat'].forEach(id => $(id).addEventListener('input', () => { save(); render(); })); })();
        $('pickBtn').onclick = () => { if (guard() && $('pickSel').value) report(FD.tampilkan(n, $('pickSel').value, by)); };
        $('mainBtn').onclick = e => { if (!guard()) return; const act = e.currentTarget.dataset.act; if (act) report(ATSC_TIMER[act](n, by)); };
        $('roundList').onclick = e => { const b = e.target.closest('[data-round]'); if (b && !b.disabled && guard()) report(ATSC_TIMER.setRound(n, +b.dataset.round, by)); };
        $('lepasBtn').onclick = () => { if (guard()) report(FD.lepas(n, by)); };
        $('endBtn').onclick = async() => {
            if (!guard()) return;
            const sc = ATSC_RESULTS.compute(ATSC.getArena(n));
            const c = await UI.confirmDialog({ title: 'Akhiri pertandingan?', okText: 'Akhiri Pertandingan', html: `<p>Timer dihentikan. Juri yang sudah menilai: <b>${sc.submitted} dari ${ATSC.RULES.judgeCount}</b>.</p><p>Pemenang belum ditetapkan; gunakan panel "Tetapkan Pemenang" di bawah.</p>` });
            if (c.ok) report(ATSC_TIMER.end(n, by));
        };
        $('resetBtn').onclick = async() => {
            if (!guard()) return;
            const a = ATSC.getArena(n);
            if (!a.match) return;
            const need = a.match.status !== 'siap';
            const c = await UI.confirmDialog({ title: 'Reset pertandingan?', okText: 'Reset', reason: need ? { label: 'Alasan reset', required: true } : null, html: '<p>Semua nilai juri, timer, dan hasil partai ini dihapus. Partai tetap tampil di arena.</p>' });
            if (c.ok) {
                correcting = false;
                report(FD.resetMatch(n, c.reason, by));
            }
        };

        /* ---------------- panel pemenang ---------------- */
        function setWForm(on) {
            $('wFields').disabled = !on;
            $('wConfirm').disabled = !on;
        }

        function renderResult(a) {
            const m = a.match,
                st = ATSC.effStatus(a),
                info = $('wInfo'),
                note = $('wNote');
            if (!m) {
                UI.setHTML(info, '<p class="muted">Belum ada partai.</p>');
                note.hidden = true;
                setWForm(false);
                $('wConfirm').hidden = false;
                $('wCorrect').hidden = true;
                return;
            }
            if (lastUid !== m.uid) {
                lastUid = m.uid;
                document.querySelectorAll('input[name="hasil"]').forEach(r => { r.checked = false; });
                $('wBasis').value = '';
                $('wNotes').value = '';
            }
            const sc = ATSC_RESULTS.compute(a),
                f = ATSC_RESULTS.fmtScore;
            const lead = sc.red.total === sc.blue.total ? 'Total sementara seimbang' : `Total sementara lebih tinggi: Sudut ${sc.red.total > sc.blue.total ? 'Kuning' : 'Biru'}`;
            const rl = ATSC_RESULTS.roundsList(a);
            const rtab = rl.length > 1 ? `<table class="list" style="margin:8px 0"><thead><tr><th>Babak</th><th class="r">Kuning</th><th class="b">Biru</th></tr></thead><tbody>${rl.map(x => `<tr><td>${esc(x.label)}${x.done ? ' (tersimpan)' : ' (berjalan)'}</td><td>${f(x.red)}</td><td>${f(x.blue)}</td></tr>`).join('')}</tbody></table>` : '';
            const r = a.result,
                official = r ? `<p class="official">HASIL RESMI: <b>${r.winnerSide ? esc(m[r.winnerSide].nama) + ' — Sudut ' + (r.winnerSide === 'red' ? 'Kuning' : 'Biru') : 'Seri / belum ada pemenang'}</b> · ${esc(r.basis)} · oleh ${esc(r.by)} · ${UI.fmtDateTime(r.at)}${r.correctionReason ? ' · koreksi: ' + esc(r.correctionReason) : ''}</p>` : '';
            UI.setHTML(info, `<table class="sum"><tr><th>Partai</th><td>${esc(m.nomor)} · Arena ${n}</td><th>Status</th><td>${ATSC.STATUS[st]}</td></tr>
      <tr><th class="r">Kuning</th><td>${esc(m.red.nama)} (${esc(m.red.kontingen)})</td><td colspan="2" class="big-n r">${f(sc.red.total)}</td></tr>
      <tr><th class="b">Biru</th><td>${esc(m.blue.nama)} (${esc(m.blue.kontingen)})</td><td colspan="2" class="big-n b">${f(sc.blue.total)}</td></tr></table>${rtab}
      <p class="muted">${lead} (hanya informasi, bukan keputusan). Juri sudah menilai: ${sc.submitted}/${ATSC.RULES.judgeCount}.</p>${official}`);
            const can = st === 'selesai' || (st === 'final' && correcting);
            setWForm(can);
            note.hidden = can || st === 'final';
            const dqSide = sc.red.dis ? 'red' : sc.blue.dis ? 'blue' : null; // saran otomatis (tetap harus dikonfirmasi Dewan)
            if (can && !correcting && dqSide && autoDq !== m.uid && !document.querySelector('input[name="hasil"]:checked')) {
                document.querySelector(`input[name="hasil"][value="${dqSide === 'red' ? 'blue' : 'red'}"]`).checked = true;
                $('wBasis').value = 'Diskualifikasi lawan';
                autoDq = m.uid;
            }
            if (!note.hidden) note.textContent = 'Akhiri pertandingan terlebih dahulu untuk menetapkan pemenang.';
            $('wCorrect').hidden = !(st === 'final' && !correcting);
            $('wConfirm').hidden = !can;
            UI.setText($('wConfirm'), correcting ? 'SIMPAN KOREKSI' : 'TETAPKAN PEMENANG');
            $('wBy').value = by;
        }
        $('wCorrect').onclick = () => {
            correcting = true;
            render();
        };
        $('wConfirm').onclick = async() => {
            if (!guard()) return;
            const pick = document.querySelector('input[name="hasil"]:checked');
            if (!pick) { UI.toast('Pilih hasil pertandingan.', 'err'); return; }
            const data = { winnerSide: pick.value === 'seri' ? null : pick.value, basis: $('wBasis').value, notes: $('wNotes').value.trim() };
            const a = ATSC.getArena(n),
                m = a.match,
                sc = ATSC_RESULTS.compute(a),
                f = ATSC_RESULTS.fmtScore;
            const lbl = data.winnerSide ? `${esc(m[data.winnerSide].nama)} — Sudut ${data.winnerSide === 'red' ? 'Kuning' : 'Biru'}` : 'Seri / belum ada pemenang';
            const c = await UI.confirmDialog({
                title: 'Konfirmasi hasil resmi',
                okText: 'Konfirmasi Hasil',
                reason: correcting ? { label: 'Alasan koreksi', required: true } : null,
                html: `<p>Apakah Anda yakin ingin mengonfirmasi hasil resmi pertandingan ini?</p><p class="official"><b>${lbl}</b><br>Dasar: ${esc(data.basis || '—')}</p><p>Total akhir — Kuning <b>${f(sc.red.total)}</b> : <b>${f(sc.blue.total)}</b> Biru</p>`
            });
            if (!c.ok) return;
            data.reason = c.reason;
            const r = ATSC_RESULTS.confirm(n, data, by);
            if (r.ok) correcting = false;
            report(r);
        };

        /* ---------------- DATA FIGHTER (form) ---------------- */
        const fieldsHTML = p => `<div class="grid">
      <label class="field"><span>Partai *</span><input id="${p}-partai"></label>
      <label class="field"><span>Babak</span><select id="${p}-babak"><option>1</option><option>2</option><option>3</option></select></label>
      <label class="field"><span>Kategori *</span><input id="${p}-kat" list="dl-kat"></label>
      <label class="field"><span>Kelas *</span><input id="${p}-kelas" list="dl-kelas"></label></div>
    <div class="grid">
      <label class="field red-f"><span>Pesilat Kuning *</span><input id="${p}-redN"></label><label class="field red-f"><span>Kontingen Kuning *</span><input id="${p}-redK"></label>
      <label class="field blue-f"><span>Pesilat Biru *</span><input id="${p}-blueN"></label><label class="field blue-f"><span>Kontingen Biru *</span><input id="${p}-blueK"></label></div>
    <div class="grid">
      <label class="field"><span>Timer per babak (menit) *</span><input id="${p}-timer" type="number" min="0.1" step="0.1" value="2"></label>
      <label class="field"><span>Babak tambahan (menit; 0 = tidak ada)</span><input id="${p}-tam" type="number" min="0" step="0.1" value="1"></label>
      <label class="field"><span>Arena</span><select id="${p}-arena"><option value="">Bebas (Arena 1 &amp; 2)</option><option value="1">Arena 1</option><option value="2">Arena 2</option></select></label></div>`;
        $('addFields').innerHTML = fieldsHTML('a');
        $('editFields').innerHTML = fieldsHTML('e');
        const g = id => $(id);
        const readF = p => {
            const t = id => g(p + '-' + id).value.trim();
            const k = FD.normKat(t('kat')) || t('kat');
            return {
                partai: t('partai'),
                babak: +g(p + '-babak').value,
                kategori: k,
                kelas: t('kelas'),
                red: { nama: t('redN'), kontingen: t('redK') },
                blue: { nama: t('blueN'), kontingen: t('blueK') },
                durasiMenit: parseFloat(g(p + '-timer').value),
                durasiTambahanMenit: g(p + '-tam').value === '' ? 0 : parseFloat(g(p + '-tam').value),
                arena: g(p + '-arena').value ? +g(p + '-arena').value : null
            };
        };
        const fillF = (p, e) => {
            g(p + '-partai').value = e.partai;
            g(p + '-babak').value = e.babak;
            g(p + '-kat').value = e.kategori;
            g(p + '-kelas').value = e.kelas;
            g(p + '-redN').value = e.red.nama;
            g(p + '-redK').value = e.red.kontingen;
            g(p + '-blueN').value = e.blue.nama;
            g(p + '-blueK').value = e.blue.kontingen;
            g(p + '-timer').value = e.durasiMenit;
            g(p + '-tam').value = e.tambahan ? e.durasiTambahanMenit : 0;
            g(p + '-arena').value = e.arena || '';
        };
        const resetAdd = s => {
            ['kat', 'kelas', 'redN', 'redK', 'blueN', 'blueK'].forEach(k => g('a-' + k).value = '');
            g('a-partai').value = FD.nextPartai(s);
        };
        g('a-partai').value = FD.nextPartai(ATSC.load());
        $('addForm').addEventListener('submit', e => {
            e.preventDefault();
            if (!guard()) return;
            const r = FD.addEntry(n, readF('a'), by);
            showErr('addErr', r.ok ? [] : r.errors);
            if (r.ok) {
                UI.toast(r.msg, 'ok');
                resetAdd(ATSC.load());
                render();
            } else UI.toast('Periksa isian.', 'err');
        });
        $('e-pick').onchange = () => {
            editSig = '';
            render();
        };
        $('editForm').addEventListener('submit', e => {
            e.preventDefault();
            if (!guard() || !$('e-pick').value) return;
            const r = FD.updateEntry(n, $('e-pick').value, readF('e'), by);
            showErr('editErr', r.ok ? [] : r.errors);
            if (r.ok) {
                editSig = '';
                UI.toast(r.msg, 'ok');
                render();
            } else UI.toast(r.msg, 'err');
        });
        $('e-del').onclick = async() => {
            if (!guard() || !$('e-pick').value) return;
            const c = await UI.confirmDialog({ title: 'Hapus partai?', okText: 'Hapus', html: '<p>Partai akan dihapus dari daftar.</p>' });
            if (c.ok) {
                editSig = '';
                report(FD.removeEntry(n, $('e-pick').value, by));
            }
        };


        /* ---------------- INPUT MASSAL PESERTA (UBAH DATA) ---------------- */
        const bVal = id => $(id).value.trim();
        /* pisah baris: ; atau Tab. 2 kolom = nama, kontingen. 3 kolom = + kelas. 4 kolom (format lama) = + kategori, kelas */
        function parseBulk() {
            const ok = [], bad = [], seen = {}, exist = ATSC.load().loting.peserta, dKat = bVal('b-kat'), dKelas = bVal('b-kelas');
            let own = 0;
            $('b-text').value.split(/\r?\n/).forEach((raw, i) => {
                if (!raw.trim()) return;
                const c = raw.split(/[;\t]/).map(x => x.trim());
                const nama = c[0] || '', kont = c[1] || '';
                let kat = '', kelas = '';
                if (c.length >= 4) { kat = c[2]; kelas = c[3]; } else kelas = c[2] || '';
                const katRaw = kat || dKat, katF = FD.normKat(katRaw), kelasF = kelas || dKelas;
                const why = !nama ? 'nama kosong' : !kont ? 'kontingen kosong' : !katRaw ? 'kategori kosong (isi kolom Kategori di atas)' : !katF ? 'kategori "' + katRaw + '" tidak dikenali (contoh: Dewasa Putra)' : !kelasF ? 'kelas kosong (isi kolom Kelas di atas)' : '';
                if (why) { bad.push('Baris ' + (i + 1) + ': ' + why + '.'); return; }
                const sig = [nama, kont, katF, kelasF].map(low).join('|');
                if (seen[sig] || exist.some(p => [p.nama, p.kontingen, p.kategori, p.kelas].map(low).join('|') === sig)) { bad.push('Baris ' + (i + 1) + ': ' + nama + ' sudah terdaftar (dilewati).'); return; }
                seen[sig] = 1; if (kelas && low(kelas) !== low(dKelas)) own++;
                ok.push({ nama, kont, kat: katF, kelas: kelasF });
            });
            return { ok, bad, own, dKat, dKelas };
        }
        const bTarget = p => (p.dKat ? (FD.normKat(p.dKat) || p.dKat) : 'kategori dari tiap baris') + ' · ' + (p.dKelas || 'kelas dari tiap baris');
        function paintBulkPeserta() {
            const p = parseBulk(), go = $('b-go');
            UI.setText($('bSummary'), p.ok.length || p.bad.length
                ? p.ok.length + ' peserta siap diimpor ke ' + bTarget(p) + (p.own ? ' (' + p.own + ' baris memakai kelas sendiri)' : '') + (p.bad.length ? ' · ' + p.bad.length + ' baris dilewati/bermasalah' : '') + '.'
                : 'Belum ada data.');
            showErr('bulkErr', p.bad.slice(0, 8).concat(p.bad.length > 8 ? ['…dan ' + (p.bad.length - 8) + ' baris lain.'] : []));
            go.disabled = !p.ok.length;
            UI.setText(go, p.dKelas ? 'Impor Semua Data ke ' + p.dKelas : 'Impor Semua Data');
            return p;
        }
        ['b-kat', 'b-kelas', 'b-text'].forEach(id => $(id).addEventListener('input', paintBulk));
        $('b-go').onclick = async () => {
            if (bMode === 'partai') return goPartai();
            if (!guard()) return;
            const p = paintBulk(); if (!p.ok.length) return;
            const c = await UI.confirmDialog({ title: 'Impor peserta?', okText: 'Impor', html: '<p><b>' + p.ok.length + '</b> peserta siap diimpor ke <b>' + esc(bTarget(p)) + '</b>.</p>' + (p.bad.length ? '<p>' + p.bad.length + ' baris bermasalah akan dilewati.</p>' : '') });
            if (!c.ok) return;
            const r = FD.importPeserta(p.ok.map(x => [x.nama, x.kont, x.kat, x.kelas].join(';')).join('\n'));
            UI.toast(r.msg, r.ok ? 'ok' : 'err');
            if (r.ok) $('b-text').value = '';
            paintBulk(); render();
        };
        paintBulk();

        /* ---------------- INPUT MASSAL PARTAI (VERSUS) ---------------- */
        var bMode = 'peserta';   // var: dipakai paintBulk() yang dipanggil lebih awal
        function paintBulk() { return bMode === 'partai' ? paintPartai() : paintBulkPeserta(); }
        /* kolom: Partai ; Kuning ; Kontingen Kuning ; Biru ; Kontingen Biru ; Kelas (opsional)
           atau 4 kolom tanpa nomor: Kuning ; Kontingen ; Biru ; Kontingen  (nomor partai otomatis) */
        function parseBulkPartai() {
            const existing = ATSC.load().fightList.slice(), ok = [], bad = [], dKat = bVal('b-kat'), dKelas = bVal('b-kelas');
            const babak = +$('b-babak').value, timer = parseFloat($('b-timer').value), tam = $('b-tam').value === '' ? 0 : parseFloat($('b-tam').value), arena = $('b-arena').value ? +$('b-arena').value : null;
            let maxNo = Math.max(0, ...existing.map(e => parseInt(e.partai, 10) || 0));
            let own = 0;
            $('b-text').value.split(/\r?\n/).forEach((raw, i) => {
                if (!raw.trim()) return;
                const c = raw.split(/[;\t]/).map(x => x.trim());
                let partai, rN, rK, bN, bK, kelas = '';
                if (c.length === 4) { rN = c[0]; rK = c[1]; bN = c[2]; bK = c[3]; partai = ''; }
                else { partai = c[0]; rN = c[1] || ''; rK = c[2] || ''; bN = c[3] || ''; bK = c[4] || ''; kelas = c[5] || ''; }
                const katF = FD.normKat(dKat), kelasF = kelas || dKelas;
                let why = !dKat ? 'kategori kosong (isi kolom Kategori di atas)' : !katF ? 'kategori "' + dKat + '" tidak dikenali (contoh: Dewasa Putra)' : !kelasF ? 'kelas kosong (isi kolom Kelas di atas)' : '';
                if (!why) {
                    if (!partai) partai = String(Math.max(maxNo, ...ok.map(x => parseInt(x.d.partai, 10) || 0)) + 1);
                    const d = { partai, babak, kategori: katF, kelas: kelasF, red: { nama: rN, kontingen: rK }, blue: { nama: bN, kontingen: bK }, durasiMenit: timer, durasiTambahanMenit: tam, arena };
                    const fake = { fightList: existing.concat(ok.map(x => ({ id: '_', partai: x.d.partai }))) };
                    const e = FD.checkEntry(fake, d);
                    if (e.length) why = e[0].replace(/\.$/, '').toLowerCase();
                    else { if (kelas && low(kelas) !== low(dKelas)) own++; ok.push({ d }); }
                }
                if (why) bad.push('Baris ' + (i + 1) + ': ' + why + '.');
            });
            return { ok, bad, own, dKat, dKelas };
        }
        function paintPartai() {
            const p = parseBulkPartai(), go = $('b-go');
            UI.setText($('bSummary'), p.ok.length || p.bad.length
                ? p.ok.length + ' partai (versus) siap dibuat di ' + bTarget(p) + (p.own ? ' (' + p.own + ' baris memakai kelas sendiri)' : '') + (p.bad.length ? ' · ' + p.bad.length + ' baris dilewati/bermasalah' : '') + '.'
                : 'Belum ada data.');
            showErr('bulkErr', p.bad.slice(0, 8).concat(p.bad.length > 8 ? ['…dan ' + (p.bad.length - 8) + ' baris lain.'] : []));
            go.disabled = !p.ok.length;
            UI.setText(go, p.ok.length ? 'Simpan ' + p.ok.length + ' Partai Jadi Bagan Versus' : 'Simpan Partai Jadi Bagan Versus');
            return p;
        }
        async function goPartai() {
            if (!guard()) return;
            const p = paintPartai(); if (!p.ok.length) return;
            const c = await UI.confirmDialog({ title: 'Buat partai?', okText: 'Simpan', html: '<p><b>' + p.ok.length + '</b> partai (versus) akan dibuat di <b>' + esc(bTarget(p)) + '</b> dan langsung tampil di BAGAN FIGHTER.</p>' + (p.bad.length ? '<p>' + p.bad.length + ' baris bermasalah akan dilewati.</p>' : '') });
            if (!c.ok) return;
            let sukses = 0, gagal = 0;
            p.ok.forEach(x => { const r = FD.addEntry(n, x.d, by); if (r.ok) sukses++; else gagal++; });
            UI.toast(sukses + ' partai dibuat' + (gagal ? ', ' + gagal + ' gagal' : '') + '.', gagal ? 'err' : 'ok');
            if (sukses) {
                $('b-text').value = '';
                $('bgKatIn').value = p.dKat ? (FD.normKat(p.dKat) || p.dKat) : '';
                $('bgKelasIn').value = p.own ? '' : p.dKelas;
                $('bgKelasIn').dispatchEvent(new Event('input'));
                showTab('bagan');
            }
            paintBulk(); render();
        }
        const setBMode = m => {
            bMode = m;
            document.querySelectorAll('#b-mode [data-bmode]').forEach(b => b.classList.toggle('active', b.dataset.bmode === m));
            $('bPartaiOpts').hidden = m !== 'partai';
            UI.setText($('b-intro'), m === 'partai' ? 'Input keseluruhan data — satu baris satu partai (versus): Partai ; Kuning ; Kontingen ; Biru ; Kontingen' : 'Input keseluruhan data — satu baris satu peserta: nama ; kontingen (boleh tempel dari Excel)');
            UI.setText($('b-label'), m === 'partai' ? 'Data partai — satu baris satu partai (boleh tempel dari Excel)' : 'Data peserta');
            $('b-text').placeholder = m === 'partai'
                ? 'Partai [Tab atau ;] Kuning [;] Kontingen Kuning [;] Biru [;] Kontingen Biru [; Kelas opsional]\n1 ; Andi ; Banda Aceh ; Budi ; Pidie\nKosongkan kolom Partai (4 kolom saja) = nomor otomatis'
                : 'Nama peserta [Tab atau ;] Kontingen\nNama peserta ; Kontingen ; Kelas (opsional)';
            paintBulk();
        };
        document.querySelectorAll('#b-mode [data-bmode]').forEach(b => { b.onclick = () => setBMode(b.dataset.bmode); });
        ['b-babak', 'b-timer', 'b-tam', 'b-arena'].forEach(id => { $(id).addEventListener('input', paintBulk); $(id).addEventListener('change', paintBulk); });

        function renderData(s) {
            const opts = s.fightList.filter(e => e.status === 'akan'),
                key = opts.map(e => e.id + e.partai).join(',');
            if (editKey !== key) {
                const cur = $('e-pick').value;
                editKey = key;
                $('e-pick').innerHTML = opts.map(e => `<option value="${esc(e.id)}">${esc(label(e))}</option>`).join('') || '<option value="">(tidak ada partai "akan bertanding")</option>';
                if (opts.some(e => e.id === cur)) $('e-pick').value = cur;
                editSig = '';
            }
            const e = opts.find(x => x.id === $('e-pick').value);
            if (e) {
                const sig = JSON.stringify(e);
                if (editSig !== sig) {
                    fillF('e', e);
                    editSig = sig;
                }
            }
            $('editNote').hidden = !(e && e.ref);
            ['kat', 'kelas', 'redN', 'redK', 'blueN', 'blueK'].forEach(k => g('e-' + k).disabled = !e || !!e.ref);
            ['partai', 'babak', 'timer', 'tam', 'arena'].forEach(k => g('e-' + k).disabled = !e);
            $('e-del').disabled = !e || !!e.ref;
            const kl = [...new Set([...s.fightList.map(x => x.kelas), ...s.loting.peserta.map(p => p.kelas)])];
            UI.setHTML($('dl-kelas'), kl.map(k => `<option value="${esc(k)}">`).join(''));
        }

        /* ---------------- DATA RIWAYAT ---------------- */
        document.querySelectorAll('#filters [data-f]').forEach(b => b.onclick = () => {
            filter = b.dataset.f;
            document.querySelectorAll('#filters [data-f]').forEach(x => x.classList.toggle('active', x === b));
            render();
        });

        function renderRiwayat(a, s) {
            const st = FD.stats(s);
            UI.setText($('stAll'), st.total);
            UI.setText($('stAkan'), st.akan);
            UI.setText($('stSudah'), st.sudah);
            const rows = s.fightList.filter(e => filter === 'semua' || (filter === 'sudah' ? e.status === 'sudah' : e.status !== 'sudah'));
            UI.setHTML($('histTable'), rows.length ? `<table class="list"><thead><tr><th>partai</th><th>nama</th><th>kontingen</th><th>kategori</th><th>kelas</th><th>tanggal</th><th>nilai</th><th>status</th><th>cetak</th></tr></thead><tbody>${rows.map(e => `<tr>
      <td>${esc(e.partai)}</td><td><span class="r">${esc(e.red.nama)}</span> vs <span class="b">${esc(e.blue.nama)}</span></td><td>${esc(e.red.kontingen)} / ${esc(e.blue.kontingen)}</td><td>${esc(e.kategori)}</td><td>${esc(e.kelas)}</td>
      <td>${dateStr(e.tanggal)}</td><td>${e.hasil ? finalScore(e, 'red') + ' : ' + finalScore(e, 'blue') : '—'}</td>
      <td>${e.status === 'sudah' ? 'Sudah' : e.status === 'tampil' ? 'Sedang tampil (Arena ' + e.arena + ')' : 'Akan · ' + (e.arena ? 'Arena ' + e.arena : 'Bebas')}</td>
      <td>${e.status === 'sudah' ? `<button class="btn btn-ghost" data-print="${esc(e.id)}">Cetak</button>` : e.status === 'akan' && (!e.arena || e.arena === n) ? `<button class="btn btn-ghost" data-show="${esc(e.id)}">Tampilkan</button>` : '—'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Belum ada data.</p>');
    UI.setHTML($('auditList'), a.audit.length ? `<table class="list"><tbody>${a.audit.slice(0, 40).map(x => `<tr><td>${UI.fmtDateTime(x.at)}</td><td>${esc(x.by)}</td><td>${esc(x.action)}</td><td>${esc(x.detail)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Belum ada aktivitas.</p>');
  }
  $('histTable').addEventListener('click', e => {
    const sb = e.target.closest('[data-show]'), pb = e.target.closest('[data-print]');
    if (sb && guard()) { const r = FD.tampilkan(n, sb.dataset.show, by); if (r.ok) showTab('monitor'); report(r); }
    if (pb) printEntry(ATSC.load().fightList.find(x => x.id === pb.dataset.print));
  });
  /* tabel cetak: nilai tiap babak (teknik, hukuman, nilai babak) + hasil keseluruhan */
  function finalScore(e, side) {
    const rs = e.hasil.rounds || [], okr = rs.length && rs.every(x => typeof x[side] === 'number');
    const v = okr ? Math.round(rs.reduce((s, x) => s + x[side], 0) * 10) / 10 : e.hasil[side];
    return Number.isInteger(v) ? String(v) : Number(v).toFixed(1);
  }
  function roundsTableHTML(e) {
    const h = e.hasil, rs = h.rounds || [], f = v => (v === undefined || v === null) ? '-' : String(v);
    if (!rs.length) return '';
    return '<table><tr><th rowspan="2">Babak</th><th colspan="3">KUNING — ' + esc(e.red.nama) + '</th><th colspan="3">BIRU — ' + esc(e.blue.nama) + '</th></tr>' +
      '<tr><th>Teknik</th><th>Hukuman</th><th>Nilai babak</th><th>Teknik</th><th>Hukuman</th><th>Nilai babak</th></tr>' +
      rs.map(x => '<tr><td>' + esc(x.label) + '</td><td>' + f(x.redTech) + '</td><td>' + f(x.redPen) + '</td><td><b>' + f(x.red) + '</b></td><td>' + f(x.blueTech) + '</td><td>' + f(x.bluePen) + '</td><td><b>' + f(x.blue) + '</b></td></tr>').join('') +
      '<tr><th>HASIL KESELURUHAN</th><th colspan="3">' + finalScore(e, 'red') + '</th><th colspan="3">' + finalScore(e, 'blue') + '</th></tr></table>';
  }
  function printEntry(e) {
    if (!e || !e.hasil) return;
    const w = window.open('', '_blank'); if (!w) { UI.toast('Pop-up diblokir browser. Izinkan pop-up untuk mencetak.', 'err'); return; }
    const win = e.hasil.winnerSide ? esc(e[e.hasil.winnerSide].nama) + ' — Sudut ' + (e.hasil.winnerSide === 'red' ? 'Kuning' : 'Biru') : 'Seri / belum ada pemenang';
    w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Hasil Partai ${esc(e.partai)}</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#000}h1{font-size:18px;margin:0}h2{margin:6px 0 18px;font-size:14px;font-weight:normal}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #000;padding:6px 10px;text-align:left}.t{font-size:20px;font-weight:bold}</style></head><body>
      <h1>AR-RANIRY TAPAK SUCI CHAMPIONSHIP IV</h1><h2>TINGKAT PROVINSI ACEH — Fight · Arena ${e.arena || '-'}</h2>
      <p><b>Partai ${esc(e.partai)}</b> · ${esc(e.kategori)} · ${esc(e.kelas)}<br>Tanggal: ${dateStr(e.tanggal)}</p>
      <table><tr><th>Sudut</th><th>Pesilat</th><th>Kontingen</th><th>Skor</th></tr>
      <tr><td>Kuning</td><td>${esc(e.red.nama)}</td><td>${esc(e.red.kontingen)}</td><td>${finalScore(e, 'red')}</td></tr>
      <tr><td>Biru</td><td>${esc(e.blue.nama)}</td><td>${esc(e.blue.kontingen)}</td><td>${finalScore(e, 'blue')}</td></tr></table>
      ${roundsTableHTML(e)}
      <p class="t">PEMENANG: ${win}</p><p>Dasar keputusan: ${esc(e.hasil.basis)}</p><p><b>Catatan Dewan:</b> ${esc(e.hasil.notes || '-')}</p><p>Dewan: ${esc(by)}</p><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  }

  /* ---------------- BAGAN FIGHTER ---------------- */
  $('bgSel').onchange = () => { bgKey = ''; render(); };
  /* ---- filter Kelas (diketik sendiri) + daftar partai di halaman BAGAN FIGHTER ---- */
  let bgRosterSig = '', bgPartaiSig = '', bgInfoSig = '';
  ['bgKelasIn', 'bgKatIn'].forEach(id => $(id).addEventListener('input', () => { bgKey = ''; $('bgSel')._k = ''; bgRosterSig = ''; bgPartaiSig = ''; bgInfoSig = ''; render(); }));
  function renderBagan(s) {
    const draws = (s && s.loting && s.loting.draws) || {}, peserta = (s && s.loting && s.loting.peserta) || [], entries = (s && s.fightList) || [];
    const typed = $('bgKelasIn').value.trim(), q = low(typed);
    const match = k => !q || low(k).includes(q);
    const typedK = $('bgKatIn').value.trim(), qk = low(typedK), matchK = k => !qk || low(k).includes(qk), ok = (kelas, kat) => match(kelas) && matchK(kat);

    /* bagan hasil loting (kalau ada) untuk kelas yang diketik */
    const keys = Object.keys(draws).filter(k => ok(draws[k].kelas, draws[k].kategori)), sig = q + '|' + qk + '#' + keys.join('|');
    if ($('bgSel')._k !== sig) {
      const cur = $('bgSel').value; $('bgSel')._k = sig;
      $('bgSel').innerHTML = keys.map(k => '<option value="' + esc(k) + '">' + esc(draws[k].kategori) + ' — ' + esc(draws[k].kelas) + '</option>').join('');
      if (keys.includes(cur)) $('bgSel').value = cur;
    }
    $('bgSel').parentNode.hidden = !keys.length;
    const d = draws[$('bgSel').value];
    UI.setHTML($('bgView'), d ? BAGAN.render(d, FD.pmap(s), s.fightList) : '');

    /* daftar partai: "PARTAI n" di atas Kuning VS Biru */
    const list = entries.filter(e => ok(e.kelas, e.kategori)).sort((a, b) => (parseInt(a.partai, 10) || 0) - (parseInt(b.partai, 10) || 0));
    const pSig = q + '|' + qk + '#' + JSON.stringify(list.map(e => [e.id, e.partai, e.status, e.arena, e.kelas, e.red.nama, e.red.kontingen, e.blue.nama, e.blue.kontingen, e.hasil ? e.hasil.red + ':' + e.hasil.blue : '']));
    if (bgPartaiSig !== pSig) {
      bgPartaiSig = pSig;
      const stat = e => e.status === 'sudah' ? 'Sudah' + (e.hasil ? ' · ' + finalScore(e, 'red') + ':' + finalScore(e, 'blue') : '') : e.status === 'tampil' ? 'Tampil · Arena ' + e.arena : 'Akan · ' + (e.arena ? 'Arena ' + e.arena : 'Bebas');
      UI.setHTML($('bgPartai'), list.length
        ? '<p class="muted" style="margin:14px 0 8px">Daftar partai: <b>' + list.length + ' partai</b></p><div class="bg-partai">' + list.map(e =>
          '<div class="partai-card"><div class="pc-head"><b>PARTAI ' + esc(e.partai) + '</b><span class="pc-tag">' + esc(stat(e)) + '</span></div>' +
          '<div class="pc-body"><div class="pc-side r"><b>' + esc(e.red.nama) + '</b><small>' + esc(e.red.kontingen) + '</small></div><div class="pc-vs">VS</div>' +
          '<div class="pc-side b"><b>' + esc(e.blue.nama) + '</b><small>' + esc(e.blue.kontingen) + '</small></div></div>' +
          '<small class="muted">' + esc(e.kategori) + ' · ' + esc(e.kelas) + '</small></div>').join('') + '</div>'
        : '');
    }

    /* peserta terdaftar yang belum punya bagan */
    const inP = p => entries.some(e => low(e.kelas) === low(p.kelas) && [e.red, e.blue].some(x => low(x.nama) === low(p.nama) && low(x.kontingen) === low(p.kontingen)));
    const roster = peserta.filter(p => ok(p.kelas, p.kategori) && !draws[BAGAN.keyOf(p.kategori, p.kelas)] && !inP(p));
    const rSig = q + '|' + qk + '#' + roster.map(p => p.id + p.nama + p.kelas).join(',');
    if (bgRosterSig !== rSig) {
      bgRosterSig = rSig;
      const groups = {};
      roster.forEach(p => { (groups[p.kelas + ' · ' + p.kategori] = groups[p.kelas + ' · ' + p.kategori] || []).push(p); });
      const gk = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
      UI.setHTML($('bgRoster'), roster.length
        ? '<p class="muted" style="margin:14px 0 8px">Peserta terdaftar (belum ada bagan): <b>' + roster.length + ' peserta</b></p><div class="bg-roster">' +
          gk.map(g => '<div class="lot-box"><h3>' + esc(g.toUpperCase()) + ' <small>' + groups[g].length + ' peserta</small></h3><ol>' +
            groups[g].map(p => '<li><span><b>' + esc(p.nama) + '</b><small>' + esc(p.kontingen) + '</small></span></li>').join('') + '</ol></div>').join('') + '</div>'
        : '');
    }

    const info = ((typed || typedK) ? [typedK && 'Kategori "' + typedK + '"', typed && 'Kelas "' + typed + '"'].filter(Boolean).join(' · ') : 'Semua kelas dan kategori') + ': ' + peserta.filter(p => ok(p.kelas, p.kategori)).length + ' peserta · ' + list.length + ' partai' + (keys.length ? ' · ' + keys.length + ' bagan' : '');
    if (bgInfoSig !== info) { bgInfoSig = info; UI.setText($('bgInfo'), info); }
    $('bgNone').hidden = keys.length > 0 || roster.length > 0 || list.length > 0;
    UI.setText($('bgNone'), (typed || typedK) ? 'Belum ada peserta, partai, atau bagan untuk filter ini.' : 'Belum ada peserta, partai, atau bagan.');
  }

  function render() {
    let a = ATSC.getArena(n);
    if (ATSC_TIMER.needsSettle(a)) { ATSC_TIMER.settle(n); a = ATSC.getArena(n); }
    const s = ATSC.load();
    renderMonitor(a, s); renderResult(a); renderData(s); renderRiwayat(a, s); renderBagan(s);
  }
  showTab('monitor'); UI.every(render, 250);
})();