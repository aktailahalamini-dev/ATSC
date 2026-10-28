/* scoreboard.js — Live Score Supabase Real-time */
(() => {
  'use strict';
  const n = UI.arenaParam();
  if (!n) { location.replace('index.html'); return; }
  const $ = UI.$, R = ATSC.RULES;
  document.title = `Live Score Arena ${n} — ATSC IV`;
  $('arenaTag').textContent = `ARENA ${n} · LIVE SCORE`;
  $('fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();

  const pill = (t, on) => `<span class="pill${on ? ' on' : ''}">${t}</span>`;
  const penHTML = s => R.penaltyBtns.map(b => `<span class="pill${(s[b.key] || [])[b.idx] ? ' on' : ''}${b.key === 'dis' ? ' dis' : ''}" title="${b.name}">${b.label}</span>`).join('');

  // Fungsi untuk merender tampilan berdasarkan data dari Supabase
  function renderUI(matchData) {
    const sb = $('statusBar');
    if (!matchData || !matchData.match) {
      UI.setText(sb, 'MENUNGGU PERTANDINGAN');
      ['redName', 'blueName'].forEach(i => UI.setText($(i), '—')); 
      ['redKont', 'blueKont', 'kelas'].forEach(i => UI.setText($(i), ''));
      UI.setText($('partai'), '—'); UI.setText($('kategori'), '—'); UI.setText($('babak'), 'BABAK');
      UI.setText($('timer'), '00:00'); UI.setText($('redScore'), '0'); UI.setText($('blueScore'), '0');
      $('sideRed').classList.remove('dq'); $('sideBlue').classList.remove('dq'); 
      UI.setHTML($('rounds'), ''); $('winner').hidden = true; 
      return;
    }

    const a = matchData;
    const m = a.match, st = ATSC.effStatus(a);
    UI.setText(sb, ATSC.STATUS[st]); sb.dataset.st = st;

    const sc = ATSC_RESULTS.compute(a), rem = ATSC_TIMER.remaining(a);
    UI.setText($('partai'), m.nomor); UI.setText($('kategori'), m.kategori); UI.setText($('kelas'), m.kelas || '');
    UI.setText($('babak'), ATSC_TIMER.roundOf(a).label.toUpperCase());
    UI.setText($('redName'), m.red.nama); UI.setText($('redKont'), m.red.kontingen);
    UI.setText($('blueName'), m.blue.nama); UI.setText($('blueKont'), m.blue.kontingen);
    UI.setNum($('redScore'), ATSC_RESULTS.fmtScore(sc.red.score)); 
    UI.setNum($('blueScore'), ATSC_RESULTS.fmtScore(sc.blue.score));
    $('sideRed').classList.toggle('dq', !!sc.red.dis); 
    $('sideBlue').classList.toggle('dq', !!sc.blue.dis);
    UI.setHTML($('rounds'), ATSC_RESULTS.roundsHTML(a));
    UI.setHTML($('redPen'), penHTML(sc.red)); 
    UI.setHTML($('bluePen'), penHTML(sc.blue));
    
    const t = $('timer'); 
    UI.setText(t, ATSC_TIMER.fmt(rem));
    t.classList.toggle('low', a.timer.running && rem <= 10000);
    t.classList.toggle('paused', st === 'dijeda');

    const w = $('winner');
    if (st === 'final' && a.result) {
      const r = a.result; w.hidden = false;
      w.className = 'winner ' + (r.winnerSide || 'draw');
      if (r.winnerSide) {
        UI.setText($('wTitle'), 'PEMENANG PERTANDINGAN');
        UI.setText($('wName'), `${m[r.winnerSide].nama.toUpperCase()} — SUDUT ${r.winnerSide === 'red' ? 'KUNING' : 'BIRU'}`);
        UI.setText($('wSub'), `${m[r.winnerSide].kontingen} · ${r.basis}`);
      } else {
        UI.setText($('wTitle'), 'HASIL PERTANDINGAN');
        UI.setText($('wName'), 'SERI / BELUM ADA PEMENANG');
        UI.setText($('wSub'), r.basis);
      }
    } else {
      w.hidden = true;
    }
  }

  // Ambil data awal dan pasang Real-time Listener Supabase
  async function initLiveScore() {
    // Cari data berdasarkan arena yang aktif
    const { data, error } = await window.dbSupabase
      .from('arena_state')
      .select('data')
      .ilike('id', `%_arena_${n}%`) // atau sesuaikan dengan filter ID partai aktif di arena n
      .limit(1);

    if (data && data.length > 0) {
      renderUI(data[0].data);
    }

    // Dengarkan perubahan real-time dari Supabase untuk Arena ini
    window.dbSupabase
      .channel(`public:arena_state:arena_${n}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'arena_state'
        },
        (payload) => {
          if (payload.new && payload.new.data) {
            renderUI(payload.new.data);
          }
        }
      )
      .subscribe();
  }

  initLiveScore();
})();