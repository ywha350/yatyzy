'use strict';
const categories = ['에이스','듀스','트리플','포','파이브','식스','초이스','포카드','풀하우스','스몰 스트레이트','라지 스트레이트','얏지'];
const faces = ['⚀','⚁','⚂','⚃','⚄','⚅'];
const key = 'three-player-yatzy-v1';
const newBattle = turn => ({
  start: Math.ceil(turn / 3) * 3, pot:12, marks:[], awards:[0,0,0],
  doubled:[false,false,false], last:''
});
const blank = () => ({turn:0, rolls:0, dice:[1,2,3,4,5], held:[false,false,false,false,false], cards:[[],[],[]], battle:newBattle(0)});
let game = blank();
let muted = false;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved?.cards?.length === 3) game = saved;
  muted = localStorage.getItem(key + '-mute') === 'true';
} catch {}
game.battle ??= newBattle(game.turn);
const el = id => document.getElementById(id);
const diceBox = el('dice');
const rollButton = el('roll');
const dialog = el('confirm');
let pending;
let timer;
let audio;

const arena = document.createElement('section');
arena.className = 'arena';
arena.innerHTML = '<div class="arena-head"><strong id="mission"></strong><b id="pot"></b></div><div id="marks"></div><div id="target" aria-live="polite"></div><button id="double">판돈 2배</button><div id="last" role="status"></div>';
el('turn').after(arena);
const missions = [
  ['큰 눈 대결', dice => dice.reduce((a,b) => a+b, 0), '다섯 눈의 합'],
  ['홀수 사냥', dice => dice.reduce((a,b) => a+(b%2 ? b : 0), 0), '홀수 눈의 합'],
  ['작은 눈 대결', dice => dice.reduce((a,b) => a+7-b, 0), '눈마다 7에서 빼서 합산'],
  ['짝수 사냥', dice => dice.reduce((a,b) => a+(b%2 ? 0 : b), 0), '짝수 눈의 합']
];
function mission() {
  return missions[Math.floor(game.turn / 3) % missions.length];
}
function settleBattle() {
  const battle = game.battle;
  if (game.turn < battle.start) return;
  const player = game.turn % 3;
  battle.marks[player] = mission()[1](game.dice);
  if (player !== 2) return;
  const high = Math.max(...battle.marks);
  const leaders = [0,1,2].filter(i => battle.marks[i] === high);
  const finalRound = game.turn === categories.length * 3 - 1;
  if (leaders.length === 1 || finalRound) {
    const award = battle.pot / leaders.length;
    leaders.forEach(i => battle.awards[i] += award);
    battle.last = '🏆 ' + leaders.map(i => (i+1)+'P').join(' · ') + (leaders.length > 1 ? ' 각 ' : ' ') + '+' + award + '점 획득!';
    battle.pot = 12;
  } else {
    battle.last = '🔥 공동 선두! ' + battle.pot + '점 이월';
    battle.pot += 12;
  }
  battle.marks = [];
}
function renderBattle(done, player) {
  const battle = game.battle;
  arena.hidden = done && !battle.last;
  const waiting = game.turn < battle.start;
  const [title, measure, rule] = mission();
  el('mission').textContent = done ? '마지막 대결' : waiting ? '다음 라운드부터 대결 시작' : title;
  el('pot').textContent = done || waiting ? '' : '🏆 ' + battle.pot + '점';
  el('last').textContent = battle.last;
  el('marks').hidden = el('target').hidden = waiting || done;
  const boost = el('double');
  boost.hidden = waiting || done || game.rolls > 0 || battle.doubled[player];
  boost.textContent = '🔥 판돈 2배 · 인당 한 판에 1회';
  if (waiting || done) return;
  const live = game.rolls ? measure(game.dice) : null;
  el('marks').textContent = [0,1,2].map(i => (i+1)+'P  '+(battle.marks[i] ?? (i === player ? live : null) ?? '—')).join('　│　');
  const leader = Math.max(...battle.marks);
  const target = !battle.marks.length ? '단독 1위가 상금 획득' : live > leader ? '현재 단독 선두!' : live !== null && live === leader ? '현재 공동 선두!' : (leader+1)+'점이면 역전';
  el('target').textContent = rule + ' · ' + target;
}
el('double').addEventListener('click', () => {
  const battle = game.battle;
  const player = game.turn % 3;
  if (game.rolls || battle.doubled[player] || game.turn < battle.start || game.turn >= categories.length * 3) return;
  battle.doubled[player] = true;
  battle.pot *= 2;
  sound([[220,0,.12],[440,.08,.15],[880,.16,.26]]);
  save();
  render();
});

function save() {
  try { localStorage.setItem(key, JSON.stringify(game)); } catch {}
}
function totals(card) {
  const upper = card.slice(0, 6).reduce((sum, n) => sum + (n ?? 0), 0);
  const bonus = upper >= 63 ? 35 : 0;
  return {upper, bonus, total:card.reduce((sum, n) => sum + (n ?? 0), bonus)};
}
function values(dice) {
  const counts = Array(7).fill(0);
  dice.forEach(n => counts[n]++);
  const sum = dice.reduce((a, b) => a + b, 0);
  const straight = counts.slice(1).map(n => n ? '1' : '0').join('');
  return [
    ...counts.slice(1).map((n, i) => n * (i + 1)),
    sum, counts.some(n => n >= 4) ? sum : 0,
    counts.includes(3) && counts.includes(2) ? sum : 0,
    straight.includes('1111') ? 15 : 0, straight.includes('11111') ? 30 : 0,
    counts.includes(5) ? 50 : 0
  ];
}
function sound(notes) {
  if (muted) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    audio ||= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    notes.forEach(([frequency, delay, duration]) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + delay;
      oscillator.type = 'triangle';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.11, start);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
    });
  } catch {}
}
function render() {
  const done = game.turn >= categories.length * 3;
  const player = game.turn % 3;
  const sums = game.cards.map((card, i) => {
    const sum = totals(card);
    sum.total += game.battle.awards[i];
    return sum;
  });
  renderBattle(done, player);
  const scores = values(game.dice);
  const best = Math.max(...sums.map(s => s.total));
  const winners = sums.flatMap((s, i) => s.total === best ? [i + 1 + 'P'] : []);
  el('turn').textContent = done ? winners.join(' · ') + (winners.length > 1 ? ' 공동 우승!' : ' 우승!') : (player + 1) + 'P 차례 · ' + (Math.floor(game.turn / 3) + 1) + ' / ' + categories.length;
  el('players').innerHTML = sums.map((s, i) => '<div class="' + (!done && i === player ? 'active' : '') + '">' + (i + 1) + 'P<b>' + s.total + '</b></div>').join('');
  for (const [i, button] of Array.from(diceBox.children).entries()) {
    button.textContent = game.rolls ? faces[game.dice[i] - 1] : '·';
    button.classList.toggle('held', game.held[i]);
    button.disabled = done || !game.rolls || game.rolls === 3;
    button.setAttribute('aria-label', (i + 1) + '번 주사위' + (game.rolls ? ', ' + game.dice[i] : ''));
    button.setAttribute('aria-pressed', game.held[i]);
  }
  rollButton.disabled = done || game.rolls === 3 || game.held.every(Boolean);
  rollButton.textContent = done ? '게임 종료' : game.rolls === 3 ? '점수를 선택하세요' : (game.rolls ? '다시 굴리기' : '굴리기') + ' · ' + (3 - game.rolls) + '회';
  el('hint').textContent = done ? '최고 점수 ' + best + '점' : !game.rolls ? '최대 3번 굴릴 수 있어요' : scores[11] ? '🎉 얏지!' : game.rolls === 3 ? '기록할 항목을 선택하세요' : '주사위를 탭해서 잠그고, 점수표에서 기록하세요';
  el('scores').innerHTML = categories.map((name, index) => '<tr><th scope="row">' + name + '</th>' + game.cards.map((card, i) => {
    const score = card[index];
    const selectable = !done && i === player && game.rolls && score == null;
    return '<td class="' + (!done && i === player ? 'active' : '') + '">' + (selectable
      ? '<button type="button" data-score="' + index + '" aria-label="' + name + ' ' + scores[index] + '점" class="' + (scores[index] ? 'good' : 'zero') + '">' + scores[index] + '</button>'
      : score ?? '·') + '</td>';
  }).join('') + '</tr>').join('') +
  '<tr class="summary"><th scope="row">상단 / 63</th>' + sums.map(s => '<td>' + s.upper + '</td>').join('') + '</tr>' +
  '<tr class="summary"><th scope="row">보너스</th>' + sums.map(s => '<td>' + s.bonus + '</td>').join('') + '</tr>' +
  '<tr class="summary"><th scope="row">대결 상금</th>' + game.battle.awards.map(n => '<td>' + n + '</td>').join('') + '</tr>';
  el('sound').textContent = muted ? '🔇' : '🔊';
  el('sound').setAttribute('aria-pressed', !muted);
}
for (let i = 0; i < 5; i++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('click', () => {
    game.held[i] = !game.held[i];
    sound([[game.held[i] ? 700 : 430, 0, .08]]);
    save();
    render();
  });
  diceBox.append(button);
}
rollButton.addEventListener('click', () => {
  game.dice = game.dice.map((n, i) => game.held[i] ? n : 1 + Math.floor(Math.random() * 6));
  game.rolls++;
  const yatzy = values(game.dice)[11];
  sound(yatzy ? [[523,0,.15],[659,.09,.15],[784,.18,.16],[1047,.27,.35]] : [[180,0,.07],[260,.06,.08],[360,.13,.11]]);
  clearTimeout(timer);
  diceBox.classList.remove('rolling');
  void diceBox.offsetWidth;
  diceBox.classList.add('rolling');
  timer = setTimeout(() => diceBox.classList.remove('rolling'), 250);
  save();
  render();
});
function ask(message, action) {
  pending = action;
  el('choice').textContent = message;
  dialog.returnValue = '';
  dialog.showModal();
}
dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'yes') pending?.();
  pending = undefined;
});
el('scores').addEventListener('click', event => {
  const button = event.target.closest('[data-score]');
  if (!button) return;
  const index = Number(button.dataset.score);
  const points = values(game.dice)[index];
  const record = () => {
    settleBattle();
    game.cards[game.turn % 3][index] = points;
    game.turn++;
    game.rolls = 0;
    game.held.fill(false);
    sound(game.turn % 3 === 0 ? [[523,0,.2],[659,.12,.2],[784,.24,.2],[1047,.36,.4]] : [[440,0,.12],[660,.08,.18]]);
    save();
    render();
  };
  if (points === 0) ask(categories[index] + '에 0점을 기록할까요?', record);
  else record();
});
el('reset').addEventListener('click', () => ask('새 게임을 시작할까요?', () => {
  game = blank();
  save();
  render();
}));
el('sound').addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem(key + '-mute', String(muted)); } catch {}
  sound([[660,0,.15]]);
  render();
});
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
