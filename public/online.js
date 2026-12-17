/* Modul ONLINE — dimuat hanya saat dibutuhkan (tombol 🌐 atau link #game=KODE).
   Memakai Firebase Auth (Google untuk admin, Anonymous untuk pemain) dan
   Realtime Database lewat REST + polling, tanpa library tambahan. */
'use strict';
(function(){
const FB = window.FIREBASE_CONFIG || {};
const DB = String(FB.databaseURL || '').replace(/\/$/,'');
const SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';
const RULES = {"rules":{".read":false,".write":false,
  "sharedGames":{"$code":{".read":true,".write":"auth != null && auth.token.firebase.sign_in_provider == 'google.com' && (!data.exists() || data.child('adminUid').val() == auth.uid) && (!newData.exists() || newData.child('adminUid').val() == auth.uid)"}},
  "adminGames":{"$uid":{".read":"auth != null && auth.uid == $uid",".write":"auth != null && auth.uid == $uid"}},
  "rooms":{"$code":{".read":"auth != null",".write":"auth != null"}},
  "activity":{"$code":{".read":"auth != null",".write":"auth != null"}}}};

const clientId = (()=>{ try{ let v = localStorage.getItem('kkgPaiPlayerId'); if(!v){ v = 'u' + Math.random().toString(36).slice(2,11); localStorage.setItem('kkgPaiPlayerId', v); } return v; }catch(e){ return 'u' + Math.random().toString(36).slice(2,11); } })();
let auth = null, provider = null;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = t => new Date(t || Date.now()).toLocaleString('id-ID');
const clamp = (n,a,b) => Math.min(b, Math.max(a, n));
function toArr(x, n){
  if(x == null) return n ? Array(n).fill(null) : [];
  const keys = Object.keys(x).map(Number).filter(Number.isFinite);
  const len = n ?? (keys.length ? Math.max(...keys) + 1 : 0);
  return Array.from({length:len}, (_,i) => x[i] === undefined ? null : x[i]);
}
function teamRoomCode(game, i){
  let h = 2166136261; const s = game + ':team:' + i;
  for(let k=0;k<s.length;k++){ h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
  return ('000000' + (h >>> 0).toString(36).toUpperCase()).slice(-6);
}
const makeCode = () => 'G' + Math.random().toString(36).slice(2,9).toUpperCase();
const gameUrl = code => location.origin + location.pathname + '#game=' + code;

/* ---------- Firebase ---------- */
function explainAuth(e){
  const code = e && e.code, m = {
    'auth/unauthorized-domain':'Domain situs belum diizinkan. Firebase Console → Authentication → Settings → Authorized domains → tambahkan "' + location.host + '".',
    'auth/operation-not-allowed':'Metode login belum aktif. Firebase Console → Authentication → Sign-in method → aktifkan Google dan Anonymous.',
    'auth/admin-restricted-operation':'Login Anonymous belum aktif. Firebase Console → Authentication → Sign-in method → Anonymous → Enable.',
    'auth/invalid-api-key':'API key Firebase tidak valid. Periksa firebase-config.js.',
    'auth/network-request-failed':'Koneksi ke Firebase gagal. Periksa internet atau pemblokir iklan.',
    'auth/popup-blocked':'Pop-up login diblokir browser. Izinkan pop-up lalu coba lagi.',
    'auth/popup-closed-by-user':'Jendela login ditutup sebelum selesai.',
    'auth/cancelled-popup-request':'Permintaan login sebelumnya dibatalkan. Coba lagi.'
  };
  return m[code] || ((e && e.message) || 'Kesalahan tidak diketahui') + (code ? ' [' + code + ']' : '');
}
async function initFirebase(){
  if(auth) return auth;
  if(!FB.apiKey || !DB) throw Error('Firebase belum dikonfigurasi. Isi firebase-config.js.');
  await loadScriptOnce(SDK + 'firebase-app-compat.js');
  await loadScriptOnce(SDK + 'firebase-auth-compat.js');
  firebase.initializeApp(FB);
  auth = firebase.auth();
  provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt:'select_account' });
  await new Promise(r => { const un = auth.onAuthStateChanged(()=>{ un(); r(); }); });
  return auth;
}
async function ensureAnon(){
  await initFirebase();
  if(auth.currentUser) return auth.currentUser;
  try{ return (await auth.signInAnonymously()).user; }
  catch(e){ throw Error(explainAuth(e)); }
}
async function dbReq(path, method='GET', body, query=''){
  if(!DB) throw Error('Firebase belum dikonfigurasi.');
  const params = [];
  const u = auth && auth.currentUser;
  if(u) params.push('auth=' + encodeURIComponent(await u.getIdToken()));
  if(query) params.push(query);
  const url = DB + '/' + path + '.json' + (params.length ? '?' + params.join('&') : '');
  const r = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: body === undefined ? undefined : JSON.stringify(body), cache:'no-store' });
  if(!r.ok){
    if(r.status === 401 || r.status === 403) throw Error('Akses database ditolak (HTTP ' + r.status + '). Tempel aturan database di Panduan setup (langkah 3).');
    throw Error('Firebase HTTP ' + r.status);
  }
  return r.status === 204 ? null : r.json();
}
const isAdmin = () => !!(auth && auth.currentUser && !auth.currentUser.isAnonymous);

/* ---------- Dialog admin ---------- */
const dlg = () => $('onlineDialog');
const setAdminStatus = t => { $('adminStatus').textContent = t || ''; };
let games = [];

function openDialog(){
  $('hostName').textContent = location.host;
  $('publishInfo').textContent = `Link akan memakai ${activeQuestions().length} soal dan waktu kuis ${Number($('quizSeconds').value) || 15} detik dari ⚙️ Pengaturan.`;
  if(!dlg().open) dlg().showModal();
  setAdminStatus('Menghubungkan ke Firebase…');
  initFirebase().then(()=>{ setAdminStatus(''); renderAdmin(); }).catch(e => setAdminStatus(explainAuth(e)));
}
function renderAdmin(){
  const ok = isAdmin();
  $('adminOut').hidden = ok; $('adminPanel').hidden = !ok;
  if(ok){
    const u = auth.currentUser;
    $('adminWho').textContent = 'Admin aktif: ' + (u.email || u.displayName || 'akun Google');
    refreshGames();
  }
}
async function adminLogin(){
  const btn = $('adminLogin'); btn.disabled = true; setAdminStatus('Membuka login Google…');
  try{
    await initFirebase();
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    try{ await auth.signInWithPopup(provider); }
    catch(e){
      if(e && ['auth/popup-blocked','auth/operation-not-supported-in-this-environment','auth/web-storage-unsupported'].includes(e.code)){
        sessionStorage.setItem('ut_login_redirect','1'); setAdminStatus('Mengarahkan ke login Google…');
        await auth.signInWithRedirect(provider); return;
      }
      throw e;
    }
    setAdminStatus(''); renderAdmin();
  }catch(e){ setAdminStatus('Login gagal: ' + explainAuth(e)); }
  finally{ btn.disabled = false; }
}

async function publishGame(){
  const btn = $('publishGame'); btn.disabled = true; setAdminStatus('Membuat link…');
  try{
    if(!isAdmin()) throw Error('Sesi admin berakhir. Masuk kembali.');
    const teams = $('teamNames').value.split(/[\n,]/).map(x=>x.trim()).filter(Boolean);
    if(!teams.length) throw Error('Isi minimal satu nama regu.');
    if(teams.length > 50) throw Error('Maksimal 50 regu.');
    if(new Set(teams.map(x=>x.toLocaleLowerCase('id'))).size !== teams.length) throw Error('Nama regu tidak boleh sama.');
    const title = $('gameTitle').value.trim() || 'Ular Tangga Islami';
    const code = makeCode(), qs = activeQuestions();
    const payload = { title, teamNames:teams, questions:qs, quizSeconds: Number($('quizSeconds').value) || 15, adminUid: auth.currentUser.uid, createdAt: Date.now(), questionCount: qs.length };
    await dbReq('sharedGames/' + code, 'PUT', payload);
    const url = gameUrl(code);
    let note = '';
    try{ await dbReq('adminGames/' + auth.currentUser.uid + '/' + code, 'PUT', { title, teamNames:teams, createdAt:payload.createdAt, questionCount:qs.length, url, gameCode:code }); }
    catch(e){ note = ' (Link jadi, tetapi daftar admin gagal disimpan: ' + e.message + ')'; }
    $('publishLink').value = url; $('publishResult').hidden = false;
    $('waLink').href = 'https://wa.me/?text=' + encodeURIComponent(`Ayo main Ular Tangga Islami: ${title}\n${url}`);
    const copied = await copyText(url);
    setAdminStatus('Link berhasil dibuat' + (copied ? ' dan disalin.' : '. Salin dari kotak di atas.') + note);
    refreshGames();
  }catch(e){ setAdminStatus('Gagal membuat link: ' + e.message); }
  finally{ btn.disabled = false; }
}

async function refreshGames(){
  const box = $('adminGames'); box.textContent = 'Memuat…'; $('adminDetail').innerHTML = '';
  try{
    const recs = await dbReq('adminGames/' + auth.currentUser.uid);
    games = recs ? Object.entries(recs).map(([id,v]) => ({ ...v, id })).sort((a,b) => (b.createdAt||0) - (a.createdAt||0)) : [];
    if(!games.length){ box.innerHTML = '<p class="note">Belum ada permainan. Buat link di atas.</p>'; return; }
    box.innerHTML = games.map(g => `<article class="gcard"><b>${esc(g.title)}</b><small>Kode ${esc(g.id)} · ${fmt(g.createdAt)} · ${Number(g.questionCount)||0} soal · ${toArr(g.teamNames).length} regu</small>
      <div class="row3"><button type="button" class="mini-btn" data-act="copy" data-id="${esc(g.id)}">Salin link</button><button type="button" class="mini-btn" data-act="detail" data-id="${esc(g.id)}">Lihat skor</button><button type="button" class="mini-btn danger" data-act="del" data-id="${esc(g.id)}">Hapus</button></div></article>`).join('');
  }catch(e){ box.textContent = 'Gagal memuat daftar: ' + e.message; }
}
async function loadTeams(g){
  const names = toArr(g.teamNames), out = [];
  for(let i=0;i<names.length;i++){
    const code = teamRoomCode(g.id, i); let room = null;
    try{ room = await dbReq('rooms/' + code); }catch(e){}
    out.push({ i, name:names[i], code, room });
  }
  return out;
}
async function showDetail(g){
  const out = $('adminDetail'); out.innerHTML = '<p class="note">Memuat skor regu…</p>';
  const teams = await loadTeams(g);
  const html = await Promise.all(teams.map(async t => {
    const r = t.room;
    if(!r) return `<article class="gcard"><b>${esc(t.name)}</b><small>Belum ada pemain yang bergabung.</small></article>`;
    const limit = r.playerLimit || 2, seats = toArr(r.players, limit).filter(Boolean), st = r.state || {};
    const ps = toArr(st.players);
    const sc = r.scoreboard || {}, mem = Object.values(sc.members || {}).sort((a,b)=>(b.points||0)-(a.points||0));
    let act = [];
    try{ const a = await dbReq('activity/' + t.code, 'GET', undefined, 'orderBy=%22%24key%22&limitToLast=6'); act = Object.values(a || {}).sort((x,y)=>(y.at||0)-(x.at||0)); }catch(e){}
    return `<article class="gcard"><b>${esc(t.name)} · ${esc(t.code)}</b>
      <small>${st.gameOver ? 'Partai selesai' : st.started ? 'Sedang bermain' : 'Menunggu'} · ${seats.length}/${limit} pion · nilai regu <b>${Number(sc.teamTotal)||0}</b> (${Number(sc.roundsPlayed)||0} partai)</small>
      <div class="lines">${ps.filter(Boolean).map((p,i)=>`Pion ${i+1}: ${esc(p.name)} — kotak ${p.pos||1}, pahala ${p.pahala||0}, dosa ${p.dosa||0}`).join('<br>') || seats.map(s=>esc(s.name)).join(', ')}</div>
      ${mem.length ? '<ol class="lines">' + mem.map(m=>`<li>${esc(m.name)}: <b>${m.points||0}</b> poin</li>`).join('') + '</ol>' : ''}
      ${act.length ? '<details><summary>Aktivitas terbaru</summary>' + act.map(a=>`<div class="lines">${fmt(a.at)} — ${esc(a.player||'')} (giliran ${Number(a.turnIdx||0)+1})</div>`).join('') + '</details>' : ''}</article>`;
  }));
  out.innerHTML = '<h3>Skor regu: ' + esc(g.title) + '</h3>' + html.join('');
}
async function deleteGame(g){
  if(!confirm(`Hapus permainan "${g.title}" beserta data regunya? Link tidak akan bisa dipakai lagi.`)) return;
  try{
    for(let i=0;i<toArr(g.teamNames).length;i++){ const c = teamRoomCode(g.id, i); await dbReq('rooms/' + c, 'DELETE'); await dbReq('activity/' + c, 'DELETE'); }
    await dbReq('sharedGames/' + g.id, 'DELETE');
    await dbReq('adminGames/' + auth.currentUser.uid + '/' + g.id, 'DELETE');
    setAdminStatus('Permainan dihapus.'); refreshGames();
  }catch(e){ setAdminStatus('Gagal menghapus: ' + e.message); }
}
async function exportAdmin(){
  if(!isAdmin()){ setAdminStatus('Masuk sebagai admin dulu.'); return; }
  setAdminStatus('Menyiapkan laporan…');
  const c = v => '"' + String(v ?? '').replace(/"/g,'""') + '"';
  const rows = [['Kode Game','Judul','Dibuat','Regu','Status','Pion','Nama','Kotak','Pahala','Dosa','Selesai','Nilai Regu Akumulasi']];
  for(const g of games){
    for(const t of await loadTeams(g)){
      const r = t.room, st = (r && r.state) || {}, ps = toArr(st.players).filter(Boolean);
      const base = [g.id, g.title, fmt(g.createdAt), t.name, !r ? 'Belum ada pemain' : st.gameOver ? 'Selesai' : st.started ? 'Bermain' : 'Menunggu'];
      if(!ps.length) rows.push([...base,'','','','','','',(r && r.scoreboard && r.scoreboard.teamTotal) || 0]);
      ps.forEach((p,i)=> rows.push([...base, i+1, p.name, p.pos||1, p.pahala||0, p.dosa||0, p.finished?'Ya':'Tidak', (r.scoreboard && r.scoreboard.teamTotal) || 0]));
    }
  }
  download('laporan-ular-tangga-online.csv', rows.map(r=>r.map(c).join(';')).join('\r\n'), 'text/csv;charset=utf-8;');
  setAdminStatus('Laporan diunduh.');
}

async function runChecks(){
  const out = $('checkResult'), rows = [];
  const add = (ok,label,hint) => { rows.push(`<div class="chk ${ok?'ok':'bad'}">${ok?'✓':'✗'} <b>${esc(label)}</b>${hint?`<small>${esc(hint)}</small>`:''}</div>`); out.innerHTML = rows.join(''); };
  out.textContent = 'Memeriksa…';
  add(!!(FB.apiKey && FB.authDomain && FB.databaseURL), 'Konfigurasi firebase-config.js', 'Harus berisi apiKey, authDomain, databaseURL.');
  try{ await initFirebase(); add(true, 'Memuat Firebase SDK'); }catch(e){ add(false, 'Memuat Firebase SDK', e.message); return; }
  try{ await dbReq('sharedGames/_ping'); add(true, 'Database dapat dibaca (aturan sharedGames)'); }
  catch(e){ add(false, 'Database dapat dibaca', e.message); }
  const u = auth.currentUser;
  if(u){
    try{ await dbReq('rooms/_ping'); add(true, 'Aturan ruang bermain (rooms)'); }catch(e){ add(false, 'Aturan ruang bermain (rooms)', e.message); }
  }else add(true, 'Belum login', 'Normal. Masuk admin untuk memeriksa aturan rooms.');
  add(true, 'Domain situs: ' + location.host, 'Harus ada di Authentication → Settings → Authorized domains.');
}

/* ---------- Pemain: gabung lewat link ---------- */
let joinCode = '', joinData = null, joinTeams = [];
let roomCode = '', mySeat = -1, myName = '', teamName = '', roundId = '';
let pollTimer = null, lastAt = 0, pawnsFor = -1, prevOver = false, lastSeats = [], lastLimit = 2;

function fixQuestion(q){ return { type:q.type, q:q.q, options: Array.isArray(q.options) ? q.options : [], answer:q.answer, auto: !!q.auto }; }
function showJoin(on){ $('cover').hidden = false; document.querySelector('.cover > .cover-card:not(#joinCard)').hidden = on; $('joinCard').hidden = !on; }

async function initJoin(){
  const m = location.hash.match(/game=([A-Za-z0-9_-]+)/); if(!m) return;
  joinCode = m[1]; showJoin(true);
  $('joinLocal').onclick = () => { history.replaceState(null,'',location.pathname); showJoin(false); };
  try{
    await ensureAnon();
    joinData = await dbReq('sharedGames/' + joinCode);
    if(!joinData){ $('joinSub').textContent = 'Link permainan tidak ditemukan atau sudah dihapus.'; return; }
    $('joinTitle').textContent = joinData.title || 'Ular Tangga Islami';
    $('joinSub').textContent = 'Pilih regu dan masukkan nama Anda, lalu gabung.';
    joinTeams = toArr(joinData.teamNames);
    $('joinTeam').innerHTML = joinTeams.map((n,i)=>`<option value="${i}">${esc(n)}</option>`).join('');
    const qs = toArr(joinData.questions).filter(Boolean).map(fixQuestion);
    if(qs.length){ customQuestions = qs; resetQuizShuffle(); }
    if(joinData.quizSeconds) $('quizSeconds').value = joinData.quizSeconds;
    try{ const s = JSON.parse(localStorage.getItem('ut_join_' + joinCode) || 'null'); if(s){ $('joinName').value = s.name || ''; if(s.team < joinTeams.length) $('joinTeam').value = String(s.team); } }catch(e){}
    $('joinTeam').onchange = checkTeam; await checkTeam();
    $('joinForm').hidden = false; $('joinBtn').onclick = joinTeam;
  }catch(e){ $('joinSub').textContent = 'Tidak dapat memuat permainan.'; $('joinStatus').textContent = explainAuth(e); }
}
async function checkTeam(){
  const code = teamRoomCode(joinCode, Number($('joinTeam').value));
  try{
    const lim = await dbReq('rooms/' + code + '/playerLimit');
    $('joinCount').parentNode.hidden = !!lim;
    $('joinStatus').textContent = lim ? `Regu ini sudah dibuat (${lim} pion).` : 'Anda pemain pertama di regu ini: tentukan jumlah pion.';
  }catch(e){ $('joinStatus').textContent = e.message; }
}
async function joinTeam(){
  const btn = $('joinBtn'), st = $('joinStatus'); btn.disabled = true;
  try{
    const idx = Number($('joinTeam').value), name = $('joinName').value.trim();
    if(!name) throw Error('Isi nama Anda terlebih dahulu.');
    await ensureAnon();
    const code = teamRoomCode(joinCode, idx);
    let room = await dbReq('rooms/' + code);
    if(!room || !room.playerLimit){
      const limit = Number($('joinCount').value) || 2, rid = 'r' + Date.now().toString(36);
      await dbReq('rooms/' + code, 'PATCH', { playerLimit:limit, teamName:joinTeams[idx], teamIndex:idx, gameCode:joinCode, title:joinData.title || '', createdAt:Date.now(), roundId:rid,
        scoreboard:{ teamTotal:0, roundsPlayed:0 }, state:{ started:false, gameOver:false, turnIdx:0, activePlayerCount:limit, updatedAt:Date.now(), roundId:rid } });
      room = await dbReq('rooms/' + code);
    }
    const limit = room.playerLimit, seats = toArr(room.players, limit);
    let seat = seats.findIndex(x => x && x.id === clientId);
    if(seat < 0){
      if(room.state && room.state.started && !room.state.gameOver) throw Error('Permainan regu ini sedang berlangsung. Coba lagi setelah selesai.');
      for(let i=0;i<limit && seat<0;i++){
        if(seats[i]) continue;
        await dbReq(`rooms/${code}/players/${i}`, 'PUT', { id:clientId, name, joinedAt:Date.now() });
        const chk = await dbReq(`rooms/${code}/players/${i}`);
        if(chk && chk.id === clientId) seat = i;
      }
      if(seat < 0) throw Error('Semua pion di regu ini sudah terisi. Pilih regu lain.');
    }else await dbReq(`rooms/${code}/players/${seat}/name`, 'PUT', name);
    try{ localStorage.setItem('ut_join_' + joinCode, JSON.stringify({ team:idx, name })); }catch(e){}
    enterRoom(code, seat, name, joinTeams[idx]);
  }catch(e){ st.textContent = e.message; }
  finally{ btn.disabled = false; }
}

/* ---------- Ruang online ---------- */
function enterRoom(code, seat, name, team){
  roomCode = code; mySeat = seat; myName = name; teamName = team; lastAt = 0; pawnsFor = -1; prevOver = false;
  Online.active = true; Online.seat = seat; Online.started = false; Online.push = pushState;
  document.body.classList.add('online');
  $('cover').hidden = true; $('onlineBox').hidden = false;
  $('hostStart').onclick = () => run(hostStart); $('replayBtn').onclick = () => run(replay);
  $('leaveRoom').onclick = leave;
  session++; startPoll();
}
function leave(){
  if(Online.started && !gameOver && !confirm('Keluar dari permainan? Anda bisa bergabung lagi lewat link yang sama.')) return;
  clearTimeout(pollTimer); history.replaceState(null,'',location.hash); location.reload();
}
async function run(fn){ try{ await fn(); }catch(e){ $('roomStatus').textContent = e.message; } }
function startPoll(){
  clearTimeout(pollTimer); let busy = false;
  const tick = async () => {
    if(!roomCode) return;
    if(!busy){ busy = true; try{ await pollOnce(); }catch(e){ $('roomStatus').textContent = 'Sinkronisasi gagal: ' + e.message; } busy = false; }
    pollTimer = setTimeout(tick, document.hidden ? 8000 : 2000);
  };
  tick();
}
async function pollOnce(){
  const data = await dbReq('rooms/' + roomCode);
  if(!data){ $('roomStatus').textContent = 'Ruang tidak ditemukan (mungkin dihapus admin).'; return; }
  const limit = clamp(Number(data.playerLimit) || 2, 2, 4), seats = toArr(data.players, limit), st = data.state || {};
  lastSeats = seats; lastLimit = limit; if(data.roundId) roundId = st.roundId || data.roundId;
  if(mySeat >= limit){ alert('Formasi ulangan tidak menyertakan Anda. Anda bisa bergabung lagi lewat link bila ada kursi kosong.'); leave(); return; }
  if(!st.started){ lobby(seats, limit); lastAt = Math.max(lastAt, Number(st.updatedAt) || 0); }
  else if(Number(st.updatedAt || 0) > lastAt){ lastAt = Number(st.updatedAt); applyState(st); }
  renderControls(seats, limit, st); renderCumulative(data.scoreboard);
}
function lobby(seats, limit){
  Online.started = false; gameOver = false; finishOrder = []; activePlayerCount = limit; turnIdx = 0;
  document.body.classList.add('lobby');
  for(let i=0;i<4;i++){
    Object.assign(players[i], { pos:1, pahala:0, dosa:0, finished:false, finishRank:0, sixChain:0, isAI:false,
      name: i < limit ? (seats[i] ? seats[i].name : 'Menunggu pion ' + (i+1)) : '-' });
    $(players[i].id).classList.remove('turn'); $('s'+(i+1)).classList.remove('active');
  }
  if(pawnsFor !== limit){ injectPawns(); pawnsFor = limit; }
  updateAllPlayers(); updateScores(); showLeaderboard(); diceBtn.disabled = true;
  $('turn').innerHTML = 'Giliran: <b>-</b>'; messageEl.textContent = 'Menunggu semua pion bergabung…';
}
function applyState(st){
  const wasStarted = Online.started;
  document.body.classList.remove('lobby');
  activePlayerCount = clamp(Number(st.activePlayerCount) || 2, 2, 4);
  toArr(st.players, activePlayerCount).forEach((d,i) => {
    if(!d) return;
    Object.assign(players[i], { pos:clamp(Number(d.pos)||1,1,100), pahala:Number(d.pahala)||0, dosa:Number(d.dosa)||0, name:d.name || `Pemain ${i+1}`, isAI:false, finished:!!d.finished, finishRank:Number(d.finishRank)||0, sixChain:Number(d.sixChain)||0 });
  });
  for(let i=activePlayerCount;i<4;i++) Object.assign(players[i], { name:'-', pos:1, isAI:true, finished:false });
  finishOrder = toArr(st.finishOrder).filter(Boolean);
  turnIdx = clamp(Number(st.turnIdx) || 0, 0, activePlayerCount - 1);
  gameOver = !!st.gameOver; Online.started = true;
  if(pawnsFor !== activePlayerCount){ injectPawns(); pawnsFor = activePlayerCount; }
  updateAllPlayers(); updateScores(); updateTurnUI(); showLeaderboard();
  if(st.lastRoll) diceVisual.textContent = st.lastRoll;
  const mine = turnIdx === mySeat && !gameOver && !players[turnIdx].finished;
  diceBtn.disabled = !mine;
  messageEl.textContent = gameOver ? 'Partai selesai!' : mine ? 'Giliran Anda — lempar dadu! 🎲' : `${st.msg ? st.msg + ' · ' : ''}Menunggu ${players[turnIdx].name}…`;
  if(!wasStarted && !gameOver) playSfx('bismillah');
  if(gameOver && !prevOver) playSfx('takbir');
  prevOver = gameOver;
}
function renderControls(seats, limit, st){
  const joined = seats.filter(Boolean).length, host = mySeat === 0, started = !!st.started || Online.started, over = !!st.gameOver || (Online.started && gameOver);
  const hs = $('hostStart'); hs.hidden = !(host && !started); hs.disabled = joined < limit;
  hs.textContent = joined < limit ? `Menunggu pion (${joined}/${limit})` : '▶ Mulai Game';
  $('replayBox').hidden = !(host && started && over);
  $('roomStatus').textContent = `${teamName} · Anda: Pion ${mySeat+1} (${myName}) · ${joined}/${limit} pion · ${over ? 'selesai' : started ? 'berlangsung' : host ? 'tekan Mulai bila semua sudah masuk' : 'menunggu pion pertama menekan Mulai'}`;
}
function renderCumulative(sc){
  const box = $('cumulative');
  if(!sc || !Number(sc.roundsPlayed)){ box.hidden = true; return; }
  box.hidden = false;
  const mem = Object.values(sc.members || {}).sort((a,b) => (b.points||0) - (a.points||0));
  $('cumulativeBody').innerHTML = `<p class="note"><b>Nilai regu: ${Number(sc.teamTotal)||0}</b> · ${Number(sc.roundsPlayed)||0} partai selesai</p>` +
    (mem.length ? '<ol class="lines">' + mem.map(m=>`<li>${esc(m.name)}: <b>${m.points||0}</b> poin (Pahala ${m.pahala||0} − Dosa ${m.dosa||0})</li>`).join('') + '</ol>' : '');
}

function snapshot(){
  return {
    players: players.slice(0, activePlayerCount).map(p => ({ id:p.id, pos:p.pos, pahala:p.pahala, dosa:p.dosa, name:p.name, finished:!!p.finished, finishRank:p.finishRank||0, sixChain:p.sixChain||0 })),
    turnIdx, activePlayerCount, gameOver, finishOrder:[...finishOrder], started:true, roundId,
    updatedAt: Math.max(Date.now(), lastAt + 1), msg: String(messageEl.textContent).slice(0,200), lastRoll, by:mySeat
  };
}
async function pushState(){
  const snap = snapshot(); lastAt = snap.updatedAt;
  let ok = false;
  for(let i=0;i<3 && !ok;i++){
    try{ await dbReq(`rooms/${roomCode}/state`, 'PUT', snap); ok = true; }
    catch(e){ if(i === 2) $('roomStatus').textContent = 'Gagal mengirim langkah: ' + e.message; else await sleep(700); }
  }
  if(!ok) return;
  if(snap.gameOver){ try{ await scoreRound(snap); }catch(e){ $('roomStatus').textContent = 'Partai selesai, tetapi nilai akumulasi gagal disimpan: ' + e.message; } }
  dbReq('activity/' + roomCode, 'POST', { at:Date.now(), seat:mySeat+1, player:myName, turnIdx:snap.turnIdx, gameOver:snap.gameOver, roundId }).catch(()=>{});
}
async function scoreRound(snap){
  const r = await dbReq('rooms/' + roomCode);
  if(!r || r.scoredRoundId === snap.roundId) return;
  const sc = r.scoreboard || {}, members = sc.members || {}, seats = toArr(r.players, r.playerLimit);
  let team = 0;
  snap.players.forEach((p,i) => {
    const pts = (Number(p.pahala)||0) - (Number(p.dosa)||0); team += pts;
    const key = (seats[i] && seats[i].id) || ('s' + i);
    const m = members[key] || { name:p.name, points:0, pahala:0, dosa:0, roundsPlayed:0 };
    m.name = p.name; m.points += pts; m.pahala += Number(p.pahala)||0; m.dosa += Number(p.dosa)||0; m.roundsPlayed = (m.roundsPlayed||0) + 1;
    members[key] = m;
  });
  sc.members = members; sc.teamTotal = (Number(sc.teamTotal)||0) + team; sc.roundsPlayed = (Number(sc.roundsPlayed)||0) + 1;
  await dbReq('rooms/' + roomCode + '/scoreboard', 'PUT', sc);
  await dbReq('rooms/' + roomCode + '/scoredRoundId', 'PUT', snap.roundId);
}
async function hostStart(){
  if(mySeat !== 0) throw Error('Hanya pion pertama yang dapat memulai.');
  const r = await dbReq('rooms/' + roomCode), limit = clamp(Number(r.playerLimit)||2, 2, 4), seats = toArr(r.players, limit);
  if(seats.some(s => !s)) throw Error('Belum semua pion bergabung.');
  roundId = 'r' + Date.now().toString(36);
  const st = { players: seats.map((s,i) => ({ id:'p'+(i+1), pos:1, pahala:0, dosa:0, name:s.name, finished:false, finishRank:0, sixChain:0 })),
    turnIdx:0, activePlayerCount:limit, gameOver:false, finishOrder:[], started:true, roundId, updatedAt:Math.max(Date.now(), lastAt+1), msg:'Game dimulai. Bismillah 🌙', lastRoll:0, by:0 };
  await dbReq('rooms/' + roomCode + '/state', 'PUT', st);
  lastAt = st.updatedAt; prevOver = false; applyState(st); renderControls(seats, limit, st);
}
async function replay(){
  const r = await dbReq('rooms/' + roomCode);
  if(!r || !r.state || !r.state.gameOver) throw Error('Ulangan baru dapat disiapkan setelah partai selesai.');
  const count = clamp(Number($('replayCount').value) || 2, 2, 4), old = toArr(r.players, r.playerLimit);
  for(let i=count;i<old.length;i++) if(old[i]) await dbReq(`rooms/${roomCode}/players/${i}`, 'DELETE');
  roundId = 'r' + Date.now().toString(36);
  await dbReq('rooms/' + roomCode + '/playerLimit', 'PUT', count);
  const st = { started:false, gameOver:false, turnIdx:0, activePlayerCount:count, updatedAt:Math.max(Date.now(), lastAt+1), roundId };
  await dbReq('rooms/' + roomCode + '/state', 'PUT', st);
  await dbReq('rooms/' + roomCode + '/roundId', 'PUT', roundId);
  lastAt = st.updatedAt; Online.started = false; prevOver = false;
  lobby(toArr(r.players, count), count);
}

/* ---------- Pengikat UI dialog ---------- */
$('adminLogin').onclick = adminLogin;
$('adminLogout').onclick = async () => { try{ await auth.signOut(); }catch(e){} setAdminStatus('Anda sudah keluar.'); renderAdmin(); };
$('publishGame').onclick = publishGame;
$('refreshGames').onclick = refreshGames;
$('exportAdmin').onclick = exportAdmin;
$('copyLink').onclick = async e => { e.target.textContent = (await copyText($('publishLink').value)) ? 'Tersalin ✓' : 'Salin manual'; setTimeout(()=> e.target.textContent = '📋 Salin', 1800); };
$('adminGames').onclick = async e => {
  const b = e.target.closest('button[data-act]'); if(!b) return;
  const g = games.find(x => x.id === b.dataset.id); if(!g) return;
  if(b.dataset.act === 'copy'){ b.textContent = (await copyText(g.url || gameUrl(g.id))) ? 'Tersalin ✓' : 'Salin manual'; }
  else if(b.dataset.act === 'detail') showDetail(g);
  else deleteGame(g);
};
$('copyHost').onclick = async e => { e.target.textContent = (await copyText(location.host)) ? 'tersalin ✓' : 'gagal'; };
$('copyRules').onclick = async e => { e.target.textContent = (await copyText(JSON.stringify(RULES, null, 2))) ? 'tersalin ✓' : 'gagal'; setTimeout(()=> e.target.textContent = 'salin aturan', 2000); };
$('runChecks').onclick = runChecks;
$('closeOnline').onclick = () => dlg().close();

async function boot(){
  if(sessionStorage.getItem('ut_login_redirect')){
    sessionStorage.removeItem('ut_login_redirect');
    try{ await initFirebase(); await auth.getRedirectResult(); }catch(e){ setAdminStatus('Login gagal: ' + explainAuth(e)); }
    openDialog();
  }
  if(/[#&]game=/.test(location.hash)) initJoin();
}

window.OnlineMod = { openDialog, boot, initJoin };
})();
