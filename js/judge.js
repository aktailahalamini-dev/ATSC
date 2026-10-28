/* judge.js — remot juri (terintegrasi Supabase) */
(() => {
  'use strict';
  const S = ATSC_AUTH.require('juri');
  if (!S) return;
  const n = S.arena, no = S.no, R = ATSC.RULES, $ = UI.$;
  UI.topbar({ title: 'JURI', session: S });
  $('jWho').textContent = `JURI ${no}`;

  const sideHTML = (key, label) => `<section class="jside ${key}" data-side="${key}"><h2>${label}</h2>
    <div class="tech-grid">${R.techButtons.map((b, i) => `<div class="tech">
      <button class="tech-btn" data-act="tech" data-side="${key}" data-i="${i}"><span class="tl">${b.label}</span><span class="tv">${b.show}</span><span class="tc" data-c="${i}">×0</span></button>
      <button class="tech-undo" data-act="undo" data-side="${key}" data-i="${i}" aria-label="Batalkan satu ${b.label}">−1</button></div>`).join('')}</div>
    <div class="pen-row">${R.penaltyBtns.map(b => `<button class="pen-btn" data-act="pen" data-side="${key}" data-f="${b.key}" data-i="${b.idx}" data-pen="${b.key}${b.idx}" title="${b.name}"><span>${b.label}</span>${b.pts ? `<small>${b.pts}</small>` : ""}</button>`).join('')}</div>
    <div class="side-sum">Input Anda: <b data-sum>0</b> · Nilai sah (≥2 juri): <b data-ofc>0</b></div></section>`;
  $('redSide').innerHTML = sideHTML('red', 'SUDUT KUNING');
  $('blueSide').innerHTML = sideHTML('blue', 'SUDUT BIRU');

  const canScore = a => !!a.match && !['siap', 'final'].includes(a.match.status);

  // Fungsi baru untuk menyinkronkan skor langsung ke Supabase
  async function syncToSupabase(matchObj, scoresObj) {
    if (!matchObj || !matchObj.nomor) return;
    
    // Membuat ID unik berdasarkan kategori, gender, dan nomor partai
    // Contoh: "dewasa_putra_partai_1"
    const kategori = matchObj.kategori || 'umum';
    const jenisKelamin = matchObj.gender || matchObj.jenisKelamin || 'putra';
    const nomorPartai = matchObj.nomor;
    const idUnik = `${kategori}_${jenisKelamin}_partai_${nomorPartai}`.toLowerCase().replace(/\s+/g, '_');

    const payloadData = {
      match: matchObj,
      scores: scoresObj,
      updated_at: Date.now()
    };

    const { error } = await window.dbSupabase
      .from('arena_state')
      .upsert([
        { id: idUnik, data: payloadData }
      ]);

    if (error) {
      console.error('Gagal sinkronisasi ke Supabase:', error.message);
    }
  }

  function paint(a) {
    const m = a.match, st = ATSC.effStatus(a), ok = canScore(a);
    const nt = $('jNotice');
    if (!m) { nt.hidden = false; nt.textContent = 'Belum ada partai di arena ini. Menunggu Dewan.'; }
    else if (m.status === 'siap') { nt.hidden = false; nt.textContent = 'Menunggu Dewan memulai pertandingan.'; }
    else if (m.status === 'final') { nt.hidden = false; nt.textContent = 'Hasil resmi sudah ditetapkan. Penilaian ditutup.'; }
    else if (m.status === 'selesai') { nt.hidden = false; nt.textContent = 'Pertandingan diakhiri oleh Dewan.'; }
    else nt.hidden = true;
    UI.setText($('jPartai'), m ? m.nomor : '—'); UI.setText($('jKat'), m ? m.kategori : '');
    UI.setText($('jBabak'), m ? ATSC_TIMER.roundOf(a).label : '—');
    UI.setText($('jUrut'), m ? (m.juri[no - 1] || '') : '');
    UI.setText($('jTimer'), m ? ATSC_TIMER.fmt(ATSC_TIMER.remaining(a)) : '00:00');
    const sEl = $('jStatus'); UI.setText(sEl, ATSC.STATUS[st]); sEl.dataset.st = st;
    const rec = a.scores[no], sc = ATSC_RESULTS.compute(a);
    ['red', 'blue'].forEach(k => {
      const root = document.querySelector(`.jside.${k}`), d = rec[k];
      root.querySelectorAll('[data-c]').forEach(e => UI.setText(e, '×' + d.tech[+e.dataset.c]));
      root.querySelectorAll('.pen-btn').forEach(e => e.classList.toggle('on', !!(d[e.dataset.f] || [])[+e.dataset.i]));
      UI.setText(root.querySelector('[data-sum]'), ATSC_RESULTS.ownOf(d));
      UI.setText(root.querySelector('[data-ofc]'), ATSC_RESULTS.fmtScore(sc[k].score));
      root.querySelectorAll('button').forEach(b => b.disabled = !ok);
      root.querySelectorAll('.pen-btn[data-f="dis"]').forEach(b => { b.disabled = !ok || !d.p[1]; });   // DIS hanya setelah P2
    });
    const be = $('jSent');
    UI.setText(be, rec.revision > 0 ? 'Tersimpan otomatis' : 'Belum ada input');
    be.dataset.ok = rec.revision > 0 ? '1' : '0';
    UI.setText($('jTime'), UI.fmtTime(rec.submittedAt));
  }
  const render = () => paint(ATSC.getArena(n));

  document.querySelector('.j-sides').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return;
    if (!ATSC_AUTH.can('juri', n)) { UI.toast('Sesi tidak sah untuk arena ini.', 'err'); return; }
    const side = b.dataset.side, i = +b.dataset.i;
    
    let currentMatch = null;
    const done = ATSC.update(n, a => {
      if (!canScore(a)) return false;
      currentMatch = a.match; // Ambil data match aktif
      const rec = a.scores[no], d = rec[side];
      if (b.dataset.act === 'tech') d.tech[i]++;
      else if (b.dataset.act === 'undo') d.tech[i] = Math.max(0, d.tech[i] - 1);
      else if (b.dataset.act === 'pen') {
        const f = b.dataset.f; d[f] = d[f] || [false, false];
        if (f === 'dis' && !d.p[1]) return false;                // diskualifikasi hanya setelah Peringatan 2
        d[f][i] = !d[f][i];
        if (f === 'p' && i === 1 && !d.p[1]) d.dis = [false];    // P2 dibatalkan -> DIS ikut batal
      }
      rec.submittedAt = Date.now(); rec.revision++;
      return true;
    });

    if (!done) {
      UI.toast('Penilaian sedang ditutup.', 'err');
    } else {
      // Panggil sinkronisasi ke Supabase setiap kali juri berhasil mengetuk tombol nilai
      const arenaData = ATSC.getArena(n);
      if (arenaData) {
        syncToSupabase(arenaData.match, arenaData.scores);
      }
    }
    render();
  });
  UI.every(render, 250);
})();