const ROWS = 5;
const COLS = 4;
const CAPACITY = 6;
const CAKES = [
  { name: 'いちご', className: 'strawberry' },
  { name: 'チョコ', className: 'chocolate' },
  { name: 'レモン', className: 'lemon' },
  { name: 'ぶどう', className: 'grape' },
  { name: '抹茶', className: 'matcha' },
  { name: 'ブルーベリー', className: 'blueberry' },
  { name: 'バニラ', className: 'vanilla' },
  { name: 'もも', className: 'peach' }
];

let board = Array(ROWS * COLS).fill(null);
let trays = [];
let selectedTray = null;
let score = 0;
let over = false;
let unlocked = 3;
let best = Number(localStorage.getItem('cake-sort-best') || 0);
let vacatedCells = new Set();
let mergedKindsByPlate = new Map();

const $ = (selector) => document.querySelector(selector);
const boardEl = $('#board');
const traysEl = $('#trays');
$('#best').textContent = best;

function updateUnlocks() {
  const next = score >= 900 ? 8 : score >= 700 ? 7 : score >= 500 ? 6 : score >= 350 ? 5 : score >= 200 ? 4 : 3;
  if (next > unlocked) {
    unlocked = next;
    showToast(`${CAKES[unlocked - 1].name}ケーキが仲間入り！`);
  }
  $('#cakeCount').textContent = `${unlocked} / 8 種`;
}

function makeTray() {
  const size = 2 + Math.floor(Math.random() * 3);
  const mixed = Math.random() < 0.68;
  const first = Math.floor(Math.random() * unlocked);
  return Array.from({ length: size }, (_, index) => {
    if (!mixed || (index === 0 && Math.random() < 0.35)) return first;
    let type = Math.floor(Math.random() * unlocked);
    if (unlocked > 1 && type === first) type = (type + 1 + Math.floor(Math.random() * (unlocked - 1))) % unlocked;
    return type;
  });
}

function newTrays() {
  trays = [makeTray(), makeTray(), makeTray()];
  selectedTray = null;
  renderTrays();
}

function typeCounts(slices) {
  return CAKES.map((_, type) => slices ? slices.filter((slice) => slice === type).length : 0);
}

function plateLabel(slices) {
  const counts = typeCounts(slices);
  return counts.map((count, type) => count ? `${CAKES[type].name}${count}切れ` : '').filter(Boolean).join('、');
}

function renderPlate(slices, small = false) {
  const plate = document.createElement('span');
  plate.className = `plate${small ? ' plate-small' : ''}`;
  plate.setAttribute('aria-hidden', 'true');
  const art = document.createElement('span');
  art.className = 'slice-art';
  slices.forEach((type, index) => {
    const slice = document.createElement('span');
    slice.className = `slice ${CAKES[type].className}`;
    slice.style.setProperty('--slice-turn', `${index * 60}deg`);
    slice.innerHTML = `<svg viewBox="0 0 40 40" focusable="false"><path class="cake-shadow" d="M20 19 8.6 4.8Q20 -2 31.4 4.8Z" transform="translate(0 3)"/><path class="cake-side" d="M20 19 8.6 4.8Q20 -2 31.4 4.8Z" transform="translate(0 2.6)"/><path class="cake-side-cream" d="M9.1 5.7Q20 -.7 30.9 5.7l-.2 1.1Q20 .5 9.3 6.8Z"/><path class="cake-side-crumb" d="M9.3 6.8Q20 .5 30.7 6.8l-.2 1.3Q20 1.8 9.5 8.1Z"/><path class="cake-top" d="M20 19 8.6 4.8Q20 -2 31.4 4.8Z"/><path class="cake-top-highlight" d="M12 5.2Q20 1.1 28 5.2"/><path class="slice-edge" d="M20 19 8.6 4.8Q20 -2 31.4 4.8Z"/>${cakeDecoration(type)}</svg>`;
    art.append(slice);
  });
  plate.append(art);
  return plate;
}

function cakeDecoration(type) {
  const decorations = [
    '<g class="topping berry"><path d="M20 4q-2-3-5-1m5 1q2-3 5-1" class="fruit-leaf"/><path d="M20 5c-7-1-8 5 0 10 8-5 7-11 0-10Z"/></g>',
    '<g class="topping choco"><path d="M15 4h10v7H15z"/><path d="M20 4v7m-5-3h5m0-2h5"/></g>',
    '<g class="topping citrus"><path d="M13 9a7 7 0 0 1 14 0Z"/><path d="M16 8l2 1m2-2v2m2-1-2 2"/></g>',
    '<g class="topping grapes"><path d="M20 5c-5-3-9 1-7 5 1 3 5 4 7 2 3 2 7 0 7-3 0-4-4-6-7-4Z"/><path d="M20 5q1-4 5-3m-5 4 4-4" class="fruit-leaf"/></g>',
    '<g class="topping matcha-leaf"><path d="M12 11q1-9 15-9-1 12-12 12Z"/><path d="m14 12 10-8m-6 5V5m2 1h3"/></g>',
    '<g class="topping blueberries"><circle cx="20" cy="8" r="5.2"/><path d="m17.5 5 2.5 1 2.5-1m-5 5 2.5-1 2.5 1m-5-5-1 2.5 1 2.5m5-5 1 2.5-1 2.5"/></g>',
    '<g class="topping vanilla"><path d="M14 10q1-6 6-6t6 6q-4-2-6 1t-6-1Z"/><path d="M17 8q3-3 6 0"/></g>',
    '<g class="topping peach-slice"><path d="M13 10a7 7 0 0 1 14 0Z"/><path d="M20 4v6m-4-5 4 5m4-5-4 5"/></g>'
  ];
  return decorations[type] || '';
}

function renderBoard() {
  boardEl.innerHTML = '';
  board.forEach((slices, index) => {
    const cell = document.createElement('button');
    cell.className = `cell ${slices ? 'occupied' : 'empty'}`;
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', slices ? `マス${index + 1}：${plateLabel(slices)}` : `空きマス ${index + 1}`);
    if (selectedTray !== null && !slices) cell.classList.add('selected-target');
    if (slices) cell.append(renderPlate(slices));
    cell.addEventListener('click', () => place(index));
    boardEl.append(cell);
  });
}

function renderTrays() {
  traysEl.innerHTML = '';
  trays.forEach((slices, index) => {
    const button = document.createElement('button');
    button.className = `tray${selectedTray === index ? ' selected' : ''}${slices ? '' : ' used'}`;
    button.setAttribute('aria-label', slices ? `お皿 ${index + 1}：${plateLabel(slices)}` : '使用済み');
    if (slices) button.append(renderPlate(slices, true));
    button.addEventListener('click', () => {
      if (!slices || over) return;
      selectedTray = selectedTray === index ? null : index;
      renderTrays();
      renderBoard();
    });
    traysEl.append(button);
  });
}

function renderCatalogue() {
  const catalog = $('#cakeCatalog');
  catalog.innerHTML = '';
  CAKES.forEach((cake, type) => {
    const item = document.createElement('div');
    item.className = `catalog-cake ${cake.className}`;
    item.append(renderPlate([type], true));
    const name = document.createElement('span');
    name.textContent = cake.name;
    item.append(name);
    catalog.append(item);
  });
}

function neighbors(index) {
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  return [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]
    .filter(([r, c]) => r >= 0 && r < ROWS && c >= 0 && c < COLS)
    .map(([r, c]) => r * COLS + c);
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.remove('show');
  void toast.offsetWidth;
  toast.classList.add('show');
}

function removeSlices(slices, type, amount) {
  let left = amount;
  for (let index = slices.length - 1; index >= 0 && left > 0; index--) {
    if (slices[index] === type) {
      slices.splice(index, 1);
      left--;
    }
  }
}

function moveSharedSlices(firstIndex, secondIndex, anchorIndex) {
  let moved = 0;
  let cleared = 0;
  for (let type = 0; type < CAKES.length; type++) {
    const first = board[firstIndex];
    const second = board[secondIndex];
    if (!first || !second) break;
    const firstCount = first.filter((slice) => slice === type).length;
    const secondCount = second.filter((slice) => slice === type).length;
    if (!firstCount || !secondCount) continue;

    let donorIndex;
    let receiverIndex;
    if (firstCount === secondCount) {
      receiverIndex = firstIndex === anchorIndex ? firstIndex : secondIndex === anchorIndex ? secondIndex : firstIndex;
      const otherIndex = receiverIndex === firstIndex ? secondIndex : firstIndex;
      if (board[receiverIndex].length === CAPACITY && board[otherIndex].length < CAPACITY) receiverIndex = otherIndex;
      donorIndex = receiverIndex === firstIndex ? secondIndex : firstIndex;
    } else {
      receiverIndex = firstCount > secondCount ? firstIndex : secondIndex;
      donorIndex = receiverIndex === firstIndex ? secondIndex : firstIndex;
    }
    const donor = board[donorIndex];
    const receiver = board[receiverIndex];
    const donorCount = donor.filter((slice) => slice === type).length;
    const freeSlots = CAPACITY - receiver.length;
    const amount = Math.min(donorCount, freeSlots);
    if (amount <= 0) continue;

    removeSlices(donor, type, amount);
    receiver.push(...Array(amount).fill(type));
    if (!mergedKindsByPlate.has(receiverIndex)) mergedKindsByPlate.set(receiverIndex, new Set());
    mergedKindsByPlate.get(receiverIndex).add(type);
    moved += amount;

    if (donor.length === 0) {
      board[donorIndex] = null;
      vacatedCells.add(donorIndex);
    }
    const completed = CAKES.findIndex((_, cakeType) => receiver.filter((slice) => slice === cakeType).length === CAPACITY);
    if (completed !== -1) {
      board[receiverIndex] = null;
      score += 100;
      cleared++;
      showToast('ケーキ完成！ +100');
    }
  }
  return { moved, cleared };
}

function settlePlates(anchorIndex) {
  let totalMoved = 0;
  let totalCleared = 0;
  vacatedCells = new Set();
  mergedKindsByPlate = new Map();
  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    for (let index = 0; index < board.length; index++) {
      if (!board[index]) continue;
      for (const neighbor of neighbors(index)) {
        if (neighbor <= index || !board[neighbor]) continue;
        const result = moveSharedSlices(index, neighbor, anchorIndex);
        if (result.moved) changed = true;
        totalMoved += result.moved;
        totalCleared += result.cleared;
        if (!board[index]) break;
      }
    }
    if (!changed) break;
  }
  const splitCount = splitMixedPlates(anchorIndex);
  updateUnlocks();
  $('#score').textContent = score;
  if (score > best) {
    best = score;
    localStorage.setItem('cake-sort-best', best);
    $('#best').textContent = best;
  }
  return { moved: totalMoved, cleared: totalCleared, split: splitCount };
}

function splitMixedPlates(anchorIndex) {
  const order = [anchorIndex, ...board.map((_, index) => index).filter((index) => index !== anchorIndex)];
  let splitCount = 0;
  for (const index of order) {
    const plate = board[index];
    if (!plate) continue;
    const groups = typeCounts(plate).map((count, type) => ({ type, count })).filter(({ count }) => count > 0)
      .sort((a, b) => b.count - a.count || a.type - b.type);
    const mergedGroups = groups.filter(({ type }) => mergedKindsByPlate.get(index)?.has(type))
      .sort((a, b) => b.count - a.count || a.type - b.type);
    if (mergedGroups.length < 2) continue;
    const spareCells = neighbors(index).filter((neighbor) => vacatedCells.has(neighbor) && board[neighbor] === null);
    if (!spareCells.length) continue;
    mergedGroups.shift();
    for (const group of mergedGroups) {
      const destination = spareCells.shift();
      if (destination === undefined) break;
      removeSlices(plate, group.type, group.count);
      board[destination] = Array(group.count).fill(group.type);
      vacatedCells.delete(destination);
      splitCount++;
    }
  }
  if (splitCount) showToast('ケーキの種類ごとにお皿を分けました');
  return splitCount;
}

function noMoveHint(index) {
  const adjacent = neighbors(index).map((neighbor) => board[neighbor]).filter(Boolean);
  if (!adjacent.length) return 'となりにお皿がありません';
  const placed = board[index];
  const shared = adjacent.flatMap((plate) => CAKES.map((_, type) => ({
    type,
    from: placed.filter((slice) => slice === type).length,
    to: plate.filter((slice) => slice === type).length,
    full: plate.length === CAPACITY
  }))).filter(({ from, to }) => from && to);
  if (!shared.length) return 'となりのお皿に同じケーキがありません';
  if (shared.every(({ from, to, full }) => {
    const receiverIsPlacedPlate = from === to || from > to;
    return receiverIsPlacedPlate ? placed.length === CAPACITY : full;
  })) return '移動先のお皿が満杯です';
  return '今回はケーキが移動しませんでした';
}

function hasMove() {
  return board.some((plate) => plate === null);
}

function gameOver() {
  if (over) return;
  over = true;
  $('#finalScore').textContent = score;
  $('#overDialog').showModal();
}

function place(index) {
  if (over || selectedTray === null || board[index]) return;
  board[index] = [...trays[selectedTray]];
  trays[selectedTray] = null;
  selectedTray = null;
  const result = settlePlates(index);
  if (!result.moved) showToast(noMoveHint(index));
  renderBoard();
  renderTrays();
  if (!hasMove()) {
    gameOver();
  } else if (trays.every((tray) => !tray)) {
    newTrays();
  }
}

function reset() {
  board = Array(ROWS * COLS).fill(null);
  trays = [];
  selectedTray = null;
  score = 0;
  over = false;
  unlocked = 3;
  $('#score').textContent = '0';
  updateUnlocks();
  $('#overDialog').close();
  newTrays();
  renderBoard();
}

$('#resetBtn').addEventListener('click', reset);
$('#helpBtn').addEventListener('click', () => $('#helpDialog').showModal());
$('.dialog-close').addEventListener('click', () => $('#helpDialog').close());
$('#gotIt').addEventListener('click', () => $('#helpDialog').close());
$('#playAgain').addEventListener('click', reset);

updateUnlocks();
newTrays();
renderBoard();
renderCatalogue();
