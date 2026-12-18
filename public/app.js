/* Ular Tangga Islami
   Aturan & logika permainan sama dengan versi asli (tangga, ular, kuis,
   tabrakan pion, bonus dadu 6, peringkat). Fitur online/Firebase dihapus. */
'use strict';

/* ---------- Konfigurasi ---------- */
const ladders = { 6:36, 32:71, 42:78, 54:85 };
const snakes  = { 40:4, 45:13, 89:48, 97:38 };
const messages = {
  1: "Mulailah dengan membaca Bismillah 🌙",
  6: "Naik tangga: +10 pahala",
  36: "Puncak tangga — +15 pahala",
  32: "Mulai tangga — +10 pahala",
  71: "Puncak tangga — +15 pahala",
  42: "Naik tangga — +10 pahala",
  78: "Puncak tangga — +15 pahala",
  54: "Naik tangga — +10 pahala",
  85: "Puncak tangga — +15 pahala",
  40: "Astaghfirullah — kena ular! (+5 dosa)",
  45: "Astaghfirullah — kena ular! (+5 dosa)",
  89: "Astaghfirullah — kena ular! (+5 dosa)",
  97: "Astaghfirullah — kena ular! (+5 dosa)",
  100:"Alhamdulillah! Sampai finish 🎉"
};
const nudges = {
  40:{x:-6,y:2}, 4:{x:4,y:-6}, 45:{x:-4,y:1}, 13:{x:6,y:-8},
  89:{x:-3,y:2},48:{x:3,y:-4},97:{x:-8,y:-2},38:{x:6,y:2},
  6:{x:-2,y:2},36:{x:3,y:-6},32:{x:2,y:-3},71:{x:-6,y:4},
  42:{x:-3,y:3},78:{x:5,y:-5},54:{x:-4,y:2},85:{x:4,y:-8}
};
const PAWN_IMG = 'assets/pion.webp';

let players = [1,2,3,4].map(n => ({
  id:'p'+n, pos:1, pahala:0, dosa:0, name:'Pemain '+n, isAI:false, finished:false, finishRank:0, sixChain:0
}));
let turnIdx = 0, gameOver = false, activePlayerCount = 4, chosenCount = 4;
let finishOrder = [];
let musicOn = false, sfxOn = true;
let session = 0; // naik setiap Mulai/Reset agar giliran Komputer lama berhenti

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const messageEl = $('message');
let lastRoll = 0;
/* Jembatan ke modul online (online.js dimuat hanya saat dibutuhkan) */
const Online = { active:false, seat:-1, started:false, push:null };

/* ---------- Audio (dimuat seperlunya) ---------- */
const audio = {
  musik: Object.assign(new Audio('assets/musik.mp3'), { loop:true, preload:'none', volume:.45 }),
  dadu: new Audio('assets/dadu.mp3'),
  bismillah: new Audio('assets/bismillah.mp3'),
  alhamdulillah: new Audio('assets/alhamdulillah.mp3'),
  astaghfirullah: new Audio('assets/astaghfirullah.mp3'),
  takbir: new Audio('assets/takbir.mp3')
};
function playSfx(name){
  if(!sfxOn || !audio[name]) return;
  try{ audio[name].currentTime = 0; audio[name].play().catch(()=>{}); }catch(e){}
}

/* ---------- Koordinat & tampilan pion ---------- */
function getBoardSize(){ return $('game-container').getBoundingClientRect().width || 619; }
function getCoordinates(pos, offsetX=0, offsetY=0){
  const boardSize = getBoardSize(), cellSize = boardSize / 10;
  const row = Math.floor((pos-1)/10); let col = (pos-1)%10;
  if(row%2===1) col = 9 - col;
  const pad = Math.round(cellSize * 0.12);
  const x = col * cellSize + pad + offsetX;
  const y = boardSize - (row + 1) * cellSize + pad + offsetY;
  return { x: Math.round(x), y: Math.round(y) };
}
function getNudge(pos){ return nudges[pos] || {x:0,y:0}; }

function injectPawns(){
  players.forEach((p,i)=>{
    const el = $(p.id);
    el.innerHTML = '';
    const img = document.createElement('img');
    img.className = 'pawn-img tint-' + ((i%4)+1);
    img.alt = p.name; img.src = PAWN_IMG; img.draggable = false;
    const sh = document.createElement('div'); sh.className = 'shadow';
    el.appendChild(sh); el.appendChild(img);
    el.style.display = i < activePlayerCount ? '' : 'none';
  });
}
function updatePlayerDom(player, offsetBase=0){
  const el = $(player.id);
  const nud = getNudge(player.pos);
  const { x,y } = getCoordinates(player.pos, offsetBase + nud.x, nud.y);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  const pawnSize = Math.max(30, Math.round(getBoardSize()/13));
  el.style.width = pawnSize + 'px'; el.style.height = pawnSize + 'px';
}
function updateAllPlayers(){
  players.forEach((p,i)=>{
    const colOffset = (i%2) * Math.max(10, Math.round(getBoardSize()/40)) - Math.max(10, Math.round(getBoardSize()/80));
    const rowOffset = Math.floor(i/2) * Math.max(6, Math.round(getBoardSize()/80));
    updatePlayerDom(p, colOffset + rowOffset);
  });
}
function updateScores(){
  for(let i=0;i<4;i++){
    const p = players[i];
    $('s'+(i+1)).hidden = i >= activePlayerCount;
    $('label'+(i+1)).textContent = (p.isAI ? '🤖 ' : '') + (p.name || `Pemain ${i+1}`);
    $('score'+(i+1)).textContent = `Pahala ${p.pahala} · Dosa ${p.dosa}`;
    $('pos'+(i+1)).textContent = p.finished ? 'Finish 🎉' : `Kotak ${p.pos}`;
  }
}
function updateTurnUI(){
  const cur = players[turnIdx];
  $('turn').innerHTML = 'Giliran: <b></b>';
  $('turn').firstElementChild.textContent = cur.name + (cur.isAI ? ' 🤖' : '');
  players.forEach((p,i)=>{
    const on = !gameOver && i === turnIdx && i < activePlayerCount;
    $(p.id).classList.toggle('turn', on);
    $('s'+(i+1)).classList.toggle('active', on);
  });
}

function spawnSparklesAt(x,y,count=10){
  const container = $('game-container');
  for(let i=0;i<count;i++){
    const s = document.createElement('div'); s.className = 'sparkle';
    s.style.left = (x + (Math.random()*80)-40) + 'px';
    s.style.top  = (y + (Math.random()*80)-80) + 'px';
    container.appendChild(s); setTimeout(()=> s.remove(), 900);
  }
}

/* ---------- Dadu ---------- */
const diceBtn = $('dice'), diceVisual = $('dice-visual');
const diceOverlay = $('diceOverlay'), diceCube = $('diceCube');
(function buildDice(){
  const PIPS = {1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
  let html = '';
  for(let n=1;n<=6;n++){
    html += `<div class="dice-face f${n}"><div class="pips">`;
    for(let c=1;c<=9;c++) html += '<div>' + (PIPS[n].includes(c) ? '<span class="dot"></span>' : '') + '</div>';
    html += '</div></div>';
  }
  diceCube.innerHTML = html;
})();

function showDiceCubeFor(result){
  diceOverlay.style.display = 'block';
  const rx = 360 * (2 + Math.floor(Math.random()*3));
  const ry = 360 * (2 + Math.floor(Math.random()*3));
  const finalTransforms = {
    1: 'rotateX(0deg) rotateY(0deg)',
    2: 'rotateX(0deg) rotateY(180deg)',
    3: 'rotateX(0deg) rotateY(-90deg)',
    4: 'rotateX(0deg) rotateY(90deg)',
    5: 'rotateX(-90deg) rotateY(0deg)',
    6: 'rotateX(90deg) rotateY(0deg)'
  };
  diceCube.style.transition = 'transform 700ms cubic-bezier(.2,.9,.2,1)';
  diceCube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
  playSfx('dadu');
  setTimeout(()=>{
    diceCube.style.transition = 'transform 450ms cubic-bezier(.15,.9,.15,1)';
    diceCube.style.transform = finalTransforms[result];
    diceVisual.textContent = result;
    setTimeout(()=> diceOverlay.style.display = 'none', 900);
  }, 650);
}

/* ---------- Animasi gerak ---------- */
async function animateMoveSteps(player, steps){
  const el = $(player.id);
  const start = player.pos;
  const rawTarget = start + steps;
  const target = rawTarget <= 100 ? rawTarget : 100 - (rawTarget - 100);
  // Maju sampai 100, lalu memantul mundur sebanyak sisa langkah.
  const path = [];
  if(rawTarget <= 100){ for(let n=start+1;n<=target;n++) path.push(n); }
  else { for(let n=start+1;n<=100;n++) path.push(n); for(let n=99;n>=target;n--) path.push(n); }
  for(const pos of path){
    player.pos = pos;
    el.style.transform = 'translateY(-10%) scale(1.03)';
    updateAllPlayers(); await sleep(150);
    el.style.transform = ''; updateAllPlayers(); await sleep(80);
  }
}
async function animateMoveTo(player, targetPos, isLadder=false){
  const el = $(player.id);
  const delta = targetPos - player.pos, steps = Math.abs(delta), dir = delta>0 ? 1 : -1;
  for(let i=0;i<steps;i++){
    player.pos += dir;
    el.style.transform = 'translateY(-6%) scale(1.02)';
    updateAllPlayers(); await sleep(140);
    el.style.transform = ''; updateAllPlayers(); await sleep(70);
  }
  if(isLadder){
    const n = getNudge(player.pos), c = getCoordinates(player.pos, n.x, n.y);
    spawnSparklesAt(c.x + 16, c.y + 8, 12);
  }
}

/* ---------- Soal & kuis ---------- */
const sampleQuestions = window.SOAL_BAWAAN || [];
let quizSeconds = 15, customQuestions = [];
let quizDeck = [], lastQuestionKey = '';
function resetQuizShuffle(){ quizDeck = []; lastQuestionKey = ''; }
function activeQuestions(){ return customQuestions.length ? customQuestions : sampleQuestions; }
function nextQuestion(){
  const bank = activeQuestions();
  if(!bank.length) return sampleQuestions[0];
  if(!quizDeck.length){
    quizDeck = bank.map((_,i)=>i);
    for(let i=quizDeck.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [quizDeck[i],quizDeck[j]] = [quizDeck[j],quizDeck[i]]; }
    if(quizDeck.length>1 && String(bank[quizDeck[quizDeck.length-1]].q) === lastQuestionKey){
      [quizDeck[0],quizDeck[quizDeck.length-1]] = [quizDeck[quizDeck.length-1],quizDeck[0]];
    }
  }
  const q = bank[quizDeck.pop()];
  lastQuestionKey = String(q.q);
  return q;
}

/* ---------- Anagram otomatis: cukup isi kata jawaban, huruf diacak sistem ---------- */
const ANAGRAM_HINT = 'Susun huruf-huruf acak berikut menjadi kata yang benar!';
const lettersOf = t => String(t||'').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
function looksScrambled(hint, answer){
  // true bila petunjuk sudah memuat huruf acak buatan penulis soal (format lama).
  const H = lettersOf(hint), A = lettersOf(answer), n = A.length, key = A.split('').sort().join('');
  if(n < 2 || H.length < n) return false;
  for(let i=0;i+n<=H.length;i++){
    const w = H.slice(i,i+n);
    if(w !== A && w.split('').sort().join('') === key) return true;
  }
  return false;
}
function scrambleWords(answer){
  return String(answer).trim().split(/\s+/).map(w=>{
    const ch = [...w.toUpperCase()]; if(new Set(ch).size < 2) return ch;
    let out = ch;
    for(let t=0;t<15;t++){
      out = [...ch];
      for(let i=out.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [out[i],out[j]] = [out[j],out[i]]; }
      if(out.join('') !== ch.join('')) break;
    }
    return out;
  });
}

function parseCSVLine(line, sep='\\'){
  const out = []; let cur = '', quoted = false;
  for(let i=0;i<line.length;i++){
    const c = line[i];
    if(c === '"'){ if(quoted && line[i+1] === '"'){ cur += '"'; i++; } else quoted = !quoted; }
    else if(c === sep && !quoted){ out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim()); return out;
}
function normalizeType(t){
  t = (t||'').toLowerCase().trim();
  if(/benar|salah|bs|true/.test(t)) return 'bs';
  if(/anagram|susun|isian/.test(t)) return 'anagram';
  return 'pg';
}
function importQuestions(text){
  const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());
  if(lines.length < 2) throw Error('CSV harus memiliki baris judul dan minimal satu soal.');
  const result = [];
  lines.slice(1).forEach(rawLine=>{
    let line = rawLine.trim();
    // Toleran terhadap ekspor spreadsheet yang membungkus seluruh baris dengan tanda kutip.
    if(line.startsWith('"') && line.endsWith('"')) line = line.slice(1,-1).replace(/""/g,'"');
    const c = parseCSVLine(line, '\\');
    let type = '', q = '', options = [], answer = '';
    if(c.length >= 4){
      type = normalizeType(c[0]); q = c[1];
      options = c[2] ? c[2].split('|').map(x=>x.trim()).filter(Boolean) : [];
      answer = c.slice(3).join('\\').trim();
    }else if(c.length === 2 && /^(bs|benar|salah)$/i.test(c[0])){
      type = 'bs'; const parts = c[1].split('|').map(x=>x.trim());
      q = parts[0] || ''; answer = parts[parts.length-1] || ''; options = ['Benar','Salah'];
    }else if(c.length === 2 && /^(anagram|isian|susun)$/i.test(c[0])){
      // Hanya kata jawaban: pertanyaan & huruf acak dibuat otomatis oleh sistem.
      type = 'anagram'; q = ''; answer = c[1]; options = [];
    }else if(c.length === 3 && /^(anagram|isian|susun)$/i.test(c[0])){
      type = 'anagram'; q = c[1];
      const parts = (c[2]||'').split('|').map(x=>x.trim());
      answer = parts[parts.length-1] || ''; options = [];
    }else if(c.length >= 2){
      type = normalizeType(c[0]); q = c[1] || ''; answer = c[c.length-1] || '';
      options = type==='bs' ? ['Benar','Salah'] : (type==='anagram' ? [] : (c[2]||'').split('|').map(x=>x.trim()).filter(Boolean));
    }
    if(!answer || (!q && type !== 'anagram')) return;
    if(type === 'bs') options = ['Benar','Salah'];
    if(type === 'anagram'){
      answer = answer.trim();
      result.push({ type, q: q || ANAGRAM_HINT, options: [], answer, auto: !q || !looksScrambled(q, answer) });
      return;
    }
    result.push({ type, q, options, answer: answer.trim() });
  });
  if(!result.length) throw Error('Tidak ada soal yang bisa dibaca. Periksa format: jenis\\soal\\opsi\\jawaban.');
  customQuestions = result; resetQuizShuffle();
  $('questionCount').textContent = `Soal kustom aktif: ${result.length} soal (menggantikan soal bawaan).`;
  return result.length;
}

function askQuiz(player, kind){
  const q = nextQuestion();
  $('quizType').textContent = kind === 'ladder' ? '🪜 UJIAN NAIK TANGGA' : '🐍 UJIAN MENGHINDARI ULAR';
  const back = $('quizBackdrop'), answers = $('quizAnswers'), feedback = $('quizFeedback'), bar = $('quizBar');
  const scr = $('quizScramble'); scr.innerHTML = ''; scr.hidden = true;
  let qText = q.q;
  if(q.type === 'anagram' && q.auto){
    qText = String(q.q).replace('{acak}','').trim();
    scrambleWords(q.answer).forEach(g=>{
      const d = document.createElement('div'); d.className = 'word';
      g.forEach(ch=>{ const sp = document.createElement('span'); sp.textContent = ch; d.appendChild(sp); });
      scr.appendChild(d);
    });
    scr.hidden = false;
  }
  $('quizQuestion').textContent = qText; answers.innerHTML = ''; feedback.textContent = '';
  return new Promise(resolve=>{
    let done = false;
    const total = Math.max(5, Math.min(120, Number($('quizSeconds').value) || 15));
    let remaining = total;
    $('quizTimer').textContent = remaining + ' dtk';
    bar.style.transition = 'none'; bar.style.width = '100%';
    back.style.display = 'flex';
    requestAnimationFrame(()=>{ bar.style.transition = ''; });
    const finish = correct=>{ if(done) return; done = true; clearInterval(timer); back.style.display = 'none'; resolve(correct); };
    const timer = setInterval(()=>{
      remaining--; $('quizTimer').textContent = remaining + ' dtk';
      bar.style.width = Math.max(0, remaining/total*100) + '%';
      if(remaining <= 0){ feedback.textContent = 'Waktu habis!'; finish(false); }
    }, 1000);
    function choose(value, button){
      if(done) return;
      const correct = String(value).trim().toLowerCase() === String(q.answer).trim().toLowerCase();
      if(button) button.classList.add(correct ? 'correct' : 'wrong');
      feedback.textContent = correct ? 'Masyaallah, jawaban benar!' : 'Belum tepat. Semangat belajar lagi!';
      setTimeout(()=>finish(correct), 650);
    }
    if(player.isAI){ setTimeout(()=>finish(Math.random() > .25), 700); return; }
    if(q.type === 'anagram'){
      const input = document.createElement('input');
      input.placeholder = 'Ketik jawaban Anda...'; input.autocomplete = 'off'; input.autocapitalize = 'characters';
      answers.appendChild(input);
      const b = document.createElement('button');
      b.className = 'btn green'; b.textContent = 'Jawab'; answers.appendChild(b);
      b.onclick = ()=>choose(input.value);
      input.addEventListener('keydown', e=>{ if(e.key === 'Enter') choose(input.value); });
      input.focus();
    }else{
      const opts = q.options && q.options.length ? q.options : ['Benar','Salah'];
      opts.forEach(opt=>{
        const b = document.createElement('button');
        b.className = 'quiz-option'; b.textContent = opt; b.onclick = ()=>choose(opt, b);
        answers.appendChild(b);
      });
    }
  });
}

/* ---------- Pendaratan: tabrakan pion, tangga, ular ---------- */
async function resolveLanding(player){
  // Jika mendarat di kotak yang sudah ditempati, pion yang lebih dulu di sana kembali ke start.
  const other = players.find(p=>p!==player && p.pos===player.pos && p.pos>1 && p.pos<100);
  if(other){
    const old = other.pos; other.pos = 1; playSfx('astaghfirullah');
    messageEl.textContent = `Astaghfirullah! ${other.name} terkejar di kotak ${old} dan kembali ke START. ${player.name} tetap melanjutkan perjalanan.`;
    updateAllPlayers(); await sleep(500);
  }
  if(ladders[player.pos]){
    const from = player.pos, correct = await askQuiz(player, 'ladder');
    if(correct){
      const to = ladders[from]; player.pahala += 10;
      messageEl.textContent = `Jawaban benar! ${player.name} naik tangga dari ${from} ke ${to}.`;
      playSfx('alhamdulillah'); await animateMoveTo(player, to, true);
    }else{
      player.pos = Math.max(1, from-1);
      messageEl.textContent = 'Jawaban salah. Kesempatan naik tangga batal; mundur satu kotak.';
      playSfx('astaghfirullah'); updateAllPlayers();
    }
  }else if(snakes[player.pos]){
    const from = player.pos, correct = await askQuiz(player, 'snake');
    if(correct){
      player.pos = Math.min(100, from+1);
      messageEl.textContent = 'Jawaban benar! Selamat dari gigitan ular, maju satu kotak.';
      playSfx('alhamdulillah'); updateAllPlayers();
    }else{
      const to = snakes[from]; player.dosa += 5;
      messageEl.textContent = `Jawaban salah. ${player.name} digigit ular dan turun ke ${to}.`;
      playSfx('astaghfirullah'); await animateMoveTo(player, to, false);
    }
  }else if(messages[player.pos]){ messageEl.textContent = messages[player.pos]; }
  updateAllPlayers(); updateScores();
}

/* ---------- Peringkat, giliran, bonus ---------- */
function showLeaderboard(){
  const board = $('leaderboard'), list = $('rank-list');
  list.innerHTML = '';
  const ordered = [...finishOrder.map(id=>players.find(p=>p.id===id)).filter(Boolean)];
  ordered.forEach((p,i)=>{ const li = document.createElement('li'); li.textContent = `Juara ${i+1}: ${p.name}`; list.appendChild(li); });
  board.hidden = ordered.length === 0;
}
function markFinished(player){
  if(player.finished) return;
  player.pos = 100; player.finished = true; player.finishRank = finishOrder.length + 1; finishOrder.push(player.id);
  playSfx('takbir');
  messageEl.textContent = `Takbir! ${player.name} meraih Juara ${player.finishRank}! Permainan berlanjut untuk menentukan peringkat berikutnya.`;
}
function advanceTurn(){
  const alive = players.slice(0,activePlayerCount).filter(p=>!p.finished);
  if(alive.length === 0){
    gameOver = true; messageEl.textContent = 'Permainan selesai! Semua juara sudah ditentukan.';
    showLeaderboard(); diceBtn.disabled = true; updateTurnUI(); return false;
  }
  for(let tries=0; tries<activePlayerCount; tries++){
    turnIdx = (turnIdx+1) % activePlayerCount;
    if(!players[turnIdx].finished) break;
  }
  updateTurnUI(); return true;
}
function handleRollBonus(player, roll){
  if(roll === 6){
    player.sixChain = (player.sixChain||0) + 1;
    if(player.sixChain < 3){
      messageEl.textContent += ` 🎲 Mendapat 6! ${player.name} berhak melempar dadu sekali lagi (lemparan 6 beruntun ${player.sixChain}/3).`;
      return true;
    }
    player.sixChain = 0; messageEl.textContent += ' Tiga kali 6 berturut-turut: giliran berakhir.'; return false;
  }
  player.sixChain = 0; return false;
}
function endGame(){
  gameOver = players.slice(0,activePlayerCount).every(p=>p.finished);
  if(gameOver){
    playSfx('takbir'); messageEl.textContent = 'Permainan selesai! Semua peringkat telah ditentukan.';
    showLeaderboard(); diceBtn.disabled = true; updateTurnUI();
  }else showLeaderboard();
}

/* ---------- Giliran Komputer & pemain ---------- */
async function aiTurn(){
  if(gameOver) return;
  const my = session;
  const current = players[turnIdx];
  if(!current || !current.isAI || current.finished) return;
  diceBtn.disabled = true; messageEl.textContent = `${current.name} (Komputer) sedang melempar...`;
  await sleep(600 + Math.random()*700); if(my !== session) return;
  const roll = Math.floor(Math.random()*6) + 1; showDiceCubeFor(roll); await sleep(900); if(my !== session) return;
  messageEl.textContent = `${current.name} mendapat angka ${roll}`;
  await animateMoveSteps(current, roll); if(my !== session) return;
  await resolveLanding(current); if(my !== session) return;
  updateAllPlayers(); updateScores();
  if(current.pos === 100){ markFinished(current); showLeaderboard(); }
  const bonus = !current.finished && handleRollBonus(current, roll);
  if(current.finished){ if(!advanceTurn()) return; }
  else if(!bonus){ if(!advanceTurn()) return; }
  else updateTurnUI();
  await sleep(300); if(my !== session) return;
  if(players[turnIdx].isAI) await aiTurn(); else diceBtn.disabled = false;
}

diceBtn.addEventListener('click', async ()=>{
  if(gameOver) return;
  if(Online.active && (!Online.started || turnIdx !== Online.seat)) return;
  const my = session;
  const current = players[turnIdx];
  if(!current || current.isAI || current.finished) return;
  diceBtn.disabled = true; messageEl.textContent = `${current.name} sedang melempar dadu...`;
  const roll = Math.floor(Math.random()*6) + 1; lastRoll = roll; showDiceCubeFor(roll); await sleep(900); if(my !== session) return;
  messageEl.textContent = `${current.name} mendapat angka ${roll}`;
  await animateMoveSteps(current, roll); if(my !== session) return;
  await resolveLanding(current); if(my !== session) return;
  updateAllPlayers(); updateScores();
  if(current.pos === 100) markFinished(current);
  const bonus = !current.finished && handleRollBonus(current, roll);
  const finishEarly = async ()=>{ endGame(); if(Online.active) await Online.push(); };
  if(current.finished){ if(!advanceTurn()){ await finishEarly(); return; } }
  else if(!bonus){ if(!advanceTurn()){ await finishEarly(); return; } }
  else updateTurnUI();
  endGame();
  if(Online.active){
    await Online.push();
    diceBtn.disabled = gameOver || turnIdx !== Online.seat || !!players[turnIdx].finished;
    return;
  }
  if(!gameOver && players[turnIdx].isAI){ setTimeout(()=>aiTurn(), 700); }
  else diceBtn.disabled = gameOver;
});

/* ---------- Mulai / Reset ---------- */
function startGame(){
  session++;
  resetQuizShuffle();
  const nm = [1,2,3,4].map(n => $('name'+n).value.trim());
  activePlayerCount = chosenCount;
  for(let i=0;i<activePlayerCount;i++){
    players[i].name = nm[i] || `Komputer ${i+1}`;
    players[i].isAI = (nm[i]==='' || nm[i].toLowerCase().includes('komputer') || nm[i].toLowerCase().includes('ai'));
    Object.assign(players[i], { pos:1, pahala:0, dosa:0, finished:false, finishRank:0, sixChain:0 });
  }
  for(let j=activePlayerCount;j<4;j++){
    Object.assign(players[j], { name:'-', isAI:true, pos:1, pahala:0, dosa:0, finished:false, finishRank:0, sixChain:0 });
  }
  injectPawns();
  turnIdx = 0; gameOver = false; finishOrder = [];
  $('cover').hidden = true;
  updateAllPlayers(); updateScores(); showLeaderboard(); diceVisual.textContent = '—';
  diceBtn.disabled = false; updateTurnUI();
  messageEl.textContent = `Game dimulai — Giliran: ${players[turnIdx].name}`;
  try{ if(!players[turnIdx].isAI) playSfx('bismillah'); }catch(e){}
  if(players[turnIdx].isAI){ diceBtn.disabled = true; setTimeout(()=>aiTurn(), 700); }
}
$('btnStart').addEventListener('click', startGame);

$('reset').addEventListener('click', ()=>{
  if(!gameOver && !confirm('Hentikan permainan ini dan kembali ke pengaturan pemain?')) return;
  session++;
  $('quizBackdrop').style.display = 'none';
  diceBtn.disabled = true; messageEl.textContent = 'Atur nama & mulai game.';
  $('cover').hidden = false;
});

/* Pilih jumlah pemain di sampul */
function setCount(n){
  chosenCount = n;
  document.querySelectorAll('#countSeg button').forEach(b=>b.classList.toggle('on', Number(b.dataset.n) === n));
  for(let i=1;i<=4;i++) $('row'+i).hidden = i > n;
}
$('countSeg').addEventListener('click', e=>{ const b = e.target.closest('button'); if(b) setCount(Number(b.dataset.n)); });
setCount(4);

/* ---------- Musik & SFX ---------- */
$('musicBtn').addEventListener('click', ()=>{
  musicOn = !musicOn;
  if(musicOn){ audio.musik.play().catch(()=>{}); } else audio.musik.pause();
  $('musicBtn').textContent = musicOn ? '🔊' : '🎵';
});
$('muteSfxBtn').addEventListener('click', ()=>{
  sfxOn = !sfxOn; $('muteSfxBtn').textContent = sfxOn ? '🔈' : '🔇';
});
document.addEventListener('visibilitychange', ()=>{
  if(!musicOn) return;
  if(document.hidden) audio.musik.pause(); else audio.musik.play().catch(()=>{});
});

/* ---------- Pengaturan & CSV ---------- */
const settings = $('settings');
$('openSettings').addEventListener('click', ()=> settings.showModal());
$('closeSettings').addEventListener('click', ()=> settings.close());

setCountText('Soal bawaan aktif');

function download(name, text, type){
  const blob = new Blob(['\uFEFF'+text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}
$('downloadTemplate').addEventListener('click', ()=>{
  const csv = 'jenis\\soal\\opsi\\jawaban\n' +
    'pg\\Surah pembuka Al-Qur’an adalah ...\\Al-Fatihah|Al-Ikhlas|An-Nas|Al-Falaq\\Al-Fatihah\n' +
    'bs\\Berkata jujur adalah akhlak terpuji.\\Benar|Salah\\Benar\n' +
    'anagram\\Ucapan salam umat Islam\\ASSALAMUALAIKUM\n' +
    'anagram\\SHOLAT';
  download('template-soal-ular-tangga.csv', csv, 'text/csv;charset=utf-8;');
});
$('quizFile').addEventListener('change', async e=>{
  const file = e.target.files[0]; if(!file) return;
  try{ importQuestions(await file.text()); }
  catch(err){ $('questionCount').textContent = 'Gagal membaca CSV: ' + err.message; }
});

/* Unduh skor & peringkat */
function csvCell(v){ return '"' + String(v ?? '').replace(/"/g,'""') + '"'; }
$('exportScores').addEventListener('click', ()=>{
  const rows = [['Peringkat','Nama Regu/Pemain','Posisi Kotak','Pahala','Dosa','Status']];
  players.slice(0, Math.max(2, activePlayerCount||0)).map((p,i)=>({p,i}))
    .sort((a,b)=>(Number(b.p.pos)||0)-(Number(a.p.pos)||0) || (Number(b.p.pahala)||0)-(Number(a.p.pahala)||0))
    .forEach(({p},i)=>rows.push([i+1, p.name||`Pemain ${i+1}`, p.pos||1, p.pahala||0, p.dosa||0, (p.pos>=100?'Juara':'Bermain')]));
  download('peringkat-ular-tangga-' + (brand.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'game') + '.csv', rows.map(r=>r.map(csvCell).join(';')).join('\r\n'), 'text/csv;charset=utf-8;');
});

/* ---------- Editor soal, tambah cepat, prompt AI ---------- */
async function copyText(text){
  try{ if(navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(text); return true; } }catch(e){}
  const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly','');
  ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
  let ok = false; try{ ok = document.execCommand('copy'); }catch(e){} ta.remove(); return ok;
}
function setCountText(prefix){
  const bank = activeQuestions(), c = t => bank.filter(q=>q.type===t).length;
  $('questionCount').textContent = `${prefix}: ${bank.length} soal (${c('pg')} pilihan ganda, ${c('bs')} benar-salah, ${c('anagram')} anagram).`;
}
function csvField(v){
  v = String(v ?? '').replace(/[\r\n]+/g,' ').replace(/\\/g,'/');
  return v.includes('"') ? '"' + v.replace(/"/g,'""') + '"' : v;
}
function questionsToCSV(bank){
  const rows = ['jenis\\soal\\opsi\\jawaban'];
  bank.forEach(q=>{
    if(q.type === 'anagram' && q.auto){
      rows.push(q.q === ANAGRAM_HINT ? `anagram\\${csvField(q.answer)}` : `anagram\\${csvField(q.q)}\\${csvField(q.answer)}`);
    }else rows.push([q.type, csvField(q.q), (q.options||[]).map(csvField).join('|'), csvField(q.answer)].join('\\'));
  });
  return rows.join('\n');
}
$('loadCsv').addEventListener('click', ()=>{ $('csvEditor').value = questionsToCSV(activeQuestions()); $('editorMsg').textContent = 'Soal aktif dimuat. Ubah lalu klik Terapkan.'; });
$('applyCsv').addEventListener('click', ()=>{
  try{
    let t = $('csvEditor').value.trim();
    if(!t) throw Error('Editor masih kosong. Klik “Muat soal aktif” atau tempel CSV.');
    if(!/^jenis\\/i.test(t)) t = 'jenis\\soal\\opsi\\jawaban\n' + t; // header otomatis
    const n = importQuestions(t);
    $('editorMsg').textContent = `✓ ${n} soal diterapkan.`;
  }catch(e){ $('editorMsg').textContent = 'CSV belum valid: ' + e.message; }
});

function updateAddForm(){
  const t = $('addType').value;
  $('addTextLabel').textContent = t === 'anagram' ? 'Petunjuk (boleh dikosongkan)' : (t === 'bs' ? 'Pernyataan' : 'Pertanyaan');
  $('addOptsWrap').hidden = t !== 'pg';
  $('addAnswerWrap').hidden = t === 'bs';
  $('addAnswerBSWrap').hidden = t !== 'bs';
  $('addAnswerLabel').textContent = t === 'anagram' ? 'Kata jawaban (huruf diacak otomatis)' : 'Jawaban benar (sama dengan salah satu pilihan)';
}
$('addType').addEventListener('change', updateAddForm); updateAddForm();
$('addBtn').addEventListener('click', ()=>{
  const msg = $('addMsg'), t = $('addType').value, text = $('addText').value.trim();
  try{
    let q;
    if(t === 'pg'){
      const options = $('addOpts').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const answer = $('addAnswer').value.trim();
      if(!text) throw Error('Pertanyaan belum diisi.');
      if(options.length < 2) throw Error('Isi minimal 2 pilihan (satu per baris).');
      const hit = options.find(o=>o.toLowerCase() === answer.toLowerCase());
      if(!hit) throw Error('Jawaban benar harus sama dengan salah satu pilihan.');
      q = { type:'pg', q:text, options, answer:hit };
    }else if(t === 'bs'){
      if(!text) throw Error('Pernyataan belum diisi.');
      q = { type:'bs', q:text, options:['Benar','Salah'], answer:$('addAnswerBS').value };
    }else{
      const answer = $('addAnswer').value.trim();
      if(!answer) throw Error('Kata jawaban belum diisi.');
      q = { type:'anagram', q:text || ANAGRAM_HINT, options:[], answer, auto: !text || !looksScrambled(text, answer) };
    }
    customQuestions = [...activeQuestions(), q]; resetQuizShuffle();
    ['addText','addOpts','addAnswer'].forEach(id=> $(id).value = '');
    setCountText('Soal aktif');
    msg.textContent = `✓ Soal ditambahkan (total ${customQuestions.length}).`;
  }catch(e){ msg.textContent = e.message; }
});

function buildQuestionPrompt(){
  const subject = $('aiSubject').value.trim() || 'Pendidikan Agama Islam';
  const grade = $('aiGrade').value.trim() || 'SD kelas 4';
  const material = $('aiMaterial').value.trim() || '(tulis materi/topik di sini)';
  const total = Math.max(1, Math.min(100, Number($('aiTotal').value) || 20));
  const distribution = $('aiMix').value.trim() || 'campuran pilihan ganda, benar-salah, dan anagram';
  return `Anda adalah guru ahli ${subject} dan penyusun asesmen untuk ${grade}. Buat tepat ${total} soal berdasarkan materi berikut: ${material}. Komposisi yang diminta: ${distribution}. Pastikan jumlah seluruh jenis tepat ${total}.

KELUARAN WAJIB: keluarkan HANYA teks CSV polos, tanpa markdown, tanpa code fence, tanpa pengantar, dan tanpa penjelasan setelah CSV. Gunakan satu karakter garis miring terbalik (\\) sebagai pemisah kolom. Baris pertama (header) harus persis:
jenis\\soal\\opsi\\jawaban

FORMAT SETIAP BARIS:
1) Pilihan ganda (4 kolom): pg\\teks pertanyaan\\pilihan A|pilihan B|pilihan C|pilihan D\\teks jawaban benar. Wajib tepat 4 opsi berbeda; jawaban harus identik persis dengan salah satu opsi.
2) Benar-salah (4 kolom): bs\\pernyataan yang dapat dinilai benar atau salah\\Benar|Salah\\Benar ATAU Salah. Jangan menaruh tanda | di dalam pernyataan.
3) Anagram (3 kolom): anagram\\petunjuk singkat\\KATA JAWABAN. Tulis HANYA petunjuk dan kata jawabannya. JANGAN menulis huruf acak, karena huruf diacak otomatis oleh aplikasi. Contoh: anagram\\Ucapan salam umat Islam\\ASSALAMUALAIKUM

ATURAN VALIDASI: gunakan pemisah backslash, bukan koma atau titik koma; tanda | hanya untuk memisahkan opsi PG dan nilai Benar|Salah; jangan membungkus seluruh baris dengan tanda kutip; jangan membuat baris baru di dalam satu soal; hindari backslash di dalam teks soal; variasikan tingkat kesulitan sesuai jenjang; gunakan bahasa Indonesia yang jelas; jangan mengulang pertanyaan; semua kunci jawaban harus akurat. Untuk ${subject}, jangan mengarang fakta atau membuat soal di luar materi yang ditentukan.`;
}
$('aiBuild').addEventListener('click', ()=>{ $('aiPrompt').value = buildQuestionPrompt(); $('aiPrompt').hidden = false; $('aiCopy').hidden = false; });
$('aiCopy').addEventListener('click', async ()=>{ $('aiCopy').textContent = (await copyText($('aiPrompt').value)) ? 'Prompt tersalin ✓' : 'Salin manual dari kotak'; setTimeout(()=> $('aiCopy').textContent = '📋 Salin Prompt', 2000); });

/* ---------- Identitas (nama persembahan & logo) ---------- */
const DEFAULT_BRAND = { name:'SDN NAGREG 05', logo:'assets/logo.webp' };
let brand = { ...DEFAULT_BRAND };
const LOGO_OK = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
function cleanBrand(b){
  const name = String((b && b.name) || '').trim().slice(0,60) || DEFAULT_BRAND.name;
  const logo = (b && typeof b.logo === 'string' && b.logo.length < 80000 && LOGO_OK.test(b.logo)) ? b.logo : DEFAULT_BRAND.logo;
  return { name, logo };
}
function applyBrand(b){
  brand = cleanBrand(b);
  document.title = 'Ular Tangga Islami | ' + brand.name;
  $('brandName').textContent = brand.name; $('brandSmall').textContent = brand.name;
  document.querySelectorAll('.brand-logo').forEach(i=>{ i.src = brand.logo; i.alt = 'Logo ' + brand.name; });
  $('favicon').type = brand.logo.startsWith('data:') ? brand.logo.slice(5, brand.logo.indexOf(';')) : 'image/webp';
  $('favicon').href = brand.logo; $('brandPreview').src = brand.logo;
}
const brandIsCustom = () => brand.name !== DEFAULT_BRAND.name || brand.logo !== DEFAULT_BRAND.logo;
function saveBrand(){
  try{ brandIsCustom() ? localStorage.setItem('ut_brand', JSON.stringify(brand)) : localStorage.removeItem('ut_brand'); }catch(e){}
}
try{ const sv = JSON.parse(localStorage.getItem('ut_brand') || 'null'); if(sv) applyBrand(sv); }catch(e){}
$('brandInput').value = brand.name === DEFAULT_BRAND.name ? '' : brand.name;
$('brandInput').addEventListener('input', ()=>{ applyBrand({ name:$('brandInput').value, logo:brand.logo }); saveBrand(); });
$('brandReset').addEventListener('click', ()=>{
  applyBrand(DEFAULT_BRAND); $('brandInput').value = ''; $('brandLogo').value = ''; saveBrand();
  $('brandMsg').textContent = 'Identitas dikembalikan ke ' + DEFAULT_BRAND.name + '.';
});
async function logoToDataURL(file){
  const url = URL.createObjectURL(file);
  try{
    const img = await new Promise((ok,no)=>{ const i = new Image(); i.onload = ()=>ok(i); i.onerror = ()=>no(Error('File bukan gambar yang valid.')); i.src = url; });
    for(const size of [192,128,96]){
      const cv = document.createElement('canvas'); cv.width = cv.height = size;
      const ctx = cv.getContext('2d'), sc = Math.min(size/img.width, size/img.height), w = img.width*sc, h = img.height*sc;
      ctx.drawImage(img, (size-w)/2, (size-h)/2, w, h);
      let out = cv.toDataURL('image/webp', .85); if(!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png');
      if(out.length < 60000) return out;
    }
    throw Error('Gambar terlalu rumit. Gunakan logo yang lebih sederhana.');
  }finally{ URL.revokeObjectURL(url); }
}
$('brandLogo').addEventListener('change', async e=>{
  const f = e.target.files[0]; if(!f) return;
  try{ applyBrand({ name:brand.name, logo: await logoToDataURL(f) }); saveBrand(); $('brandMsg').textContent = 'Logo diperbarui ✓'; }
  catch(err){ $('brandMsg').textContent = err.message; }
});

/* ---------- Petunjuk ---------- */
document.addEventListener('click', e=>{ if(e.target.closest('.help-open')) $('helpDialog').showModal(); });
$('closeHelp').addEventListener('click', ()=> $('helpDialog').close());

/* ---------- Modul online (dimuat saat dibutuhkan) ---------- */
let onlineLoading = null;
function loadScriptOnce(src){
  return new Promise((ok,no)=>{
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = ()=>{ s.remove(); no(Error('Layanan online tidak dapat dimuat. Periksa koneksi internet atau pemblokir iklan Anda.')); }; document.head.appendChild(s);
  });
}
function ensureOnline(){
  if(!onlineLoading) onlineLoading = loadScriptOnce('firebase-config.js').then(()=>loadScriptOnce('online.js')).then(()=>window.OnlineMod);
  return onlineLoading;
}
$('openOnline').addEventListener('click', async ()=>{
  try{ (await ensureOnline()).openDialog(); }catch(e){ alert(e.message); onlineLoading = null; }
});
if(/[#&]game=/.test(location.hash)){ document.querySelector('.cover > .cover-card:not(#joinCard)').hidden = true; $('joinCard').hidden = false; }
if(/[#&]game=/.test(location.hash) || sessionStorage.getItem('ut_login_redirect')){
  ensureOnline().then(m=>m.boot()).catch(e=>{ const j = $('joinStatus'); if(j) j.textContent = e.message; });
}

/* ---------- Responsif ---------- */
let rz; window.addEventListener('resize', ()=>{ cancelAnimationFrame(rz); rz = requestAnimationFrame(updateAllPlayers); });
injectPawns(); updateAllPlayers(); updateScores();
