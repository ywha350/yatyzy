'use strict';
const categories = ['에이스','듀스','트리플','포','파이브','식스','초이스','포카드','풀하우스','스몰 스트레이트','라지 스트레이트','얏지'];
const faces = ['⚀','⚁','⚂','⚃','⚄','⚅'];
const key = 'three-player-yatzy-v1';
const blank = () => ({turn:0, rolls:0, dice:[1,2,3,4,5], held:[false,false,false,false,false], cards:[[],[],[]]});
let game = blank();
let muted = false;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved?.cards?.length === 3) game = saved;
  muted = localStorage.getItem(key + '-mute') === 'true';
} catch {}
const el = id => document.getElementById(id);
const diceBox = el('dice');
const rollButton = el('roll');
const dialog = el('confirm');
let pending;
let timer;
let audio;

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
  const sums = game.cards.map(totals);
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
  '<tr class="summary"><th scope="row">보너스</th>' + sums.map(s => '<td>' + s.bonus + '</td>').join('') + '</tr>';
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
    game.cards[game.turn % 3][index] = points;
    game.turn++;
    game.rolls = 0;
    game.held.fill(false);
    sound(game.turn === categories.length * 3 ? [[523,0,.2],[659,.12,.2],[784,.24,.2],[1047,.36,.4]] : [[440,0,.12],[660,.08,.18]]);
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
