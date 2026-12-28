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
  const orderedSlices = CAKES.flatMap((_, type) => slices.filter((slice) => slice === type));
  // Six fixed wedge slots make the pieces read as a sliced cake. Grouping the
  // flavors first keeps matching slices together on a mixed plate.
  const slots = [
    { x: 50, y: 24, turn: 0 },
    { x: 73, y: 37, turn: 60 },
    { x: 73, y: 63, turn: 120 },
    { x: 50, y: 76, turn: 180 },
    { x: 27, y: 63, turn: 240 },
    { x: 27, y: 37, turn: 300 }
  ];
  orderedSlices.forEach((type, index) => {
    const slice = document.createElement('span');
    slice.className = `slice ${CAKES[type].className}`;
    const slot = slots[index];
    slice.style.setProperty('--slice-x', `${slot.x}%`);
    slice.style.setProperty('--slice-y', `${slot.y}%`);
    slice.style.setProperty('--slice-size', '54%');
    slice.style.setProperty('--slice-turn', `${slot.turn}deg`);
    art.append(slice);
  });
  plate.append(art);
  return plate;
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

function countType(slices, type) {
  return slices?.filter((slice) => slice === type).length || 0;
}

function finishPlateIfComplete(index, type) {
  if (board[index] && countType(board[index], type) === CAPACITY) {
    board[index] = null;
    score += 100;
    showToast('ケーキ完成！ +100');
    return true;
  }
  return false;
}

function transferType(donorIndex, receiverIndex, type) {
  const donor = board[donorIndex];
  const receiver = board[receiverIndex];
  if (!donor || !receiver) return 0;
  const amount = Math.min(countType(donor, type), CAPACITY - receiver.length);
  if (amount <= 0) return 0;
  removeSlices(donor, type, amount);
  receiver.push(...Array(amount).fill(type));
  if (!mergedKindsByPlate.has(receiverIndex)) mergedKindsByPlate.set(receiverIndex, new Set());
  mergedKindsByPlate.get(receiverIndex).add(type);
  if (donor.length === 0) {
    board[donorIndex] = null;
    vacatedCells.add(donorIndex);
  }
  finishPlateIfComplete(receiverIndex, type);
  return amount;
}

function mergePair(firstIndex, secondIndex, anchorIndex) {
  if (!board[firstIndex] || !board[secondIndex]) return 0;
  let moved = 0;
  for (let type = 0; type < CAKES.length; type++) {
    const firstCount = countType(board[firstIndex], type);
    const secondCount = countType(board[secondIndex], type);
    if (!firstCount || !secondCount) continue;

    // On the placement step, the new plate is the predictable receiver.
    // Elsewhere prefer the larger flavor group, then the plate with more room,
    // then the lower board index. If the preferred plate is full, use its neighbor.
    let receiverIndex;
    if (firstIndex === anchorIndex || secondIndex === anchorIndex) receiverIndex = anchorIndex;
    else {
      const preferred = firstCount === secondCount
        ? (CAPACITY - board[firstIndex].length >= CAPACITY - board[secondIndex].length ? firstIndex : secondIndex)
        : (firstCount > secondCount ? firstIndex : secondIndex);
      const alternate = preferred === firstIndex ? secondIndex : firstIndex;
      receiverIndex = board[preferred].length < CAPACITY ? preferred : alternate;
    }
    const donorIndex = receiverIndex === firstIndex ? secondIndex : firstIndex;
    moved += transferType(donorIndex, receiverIndex, type);
    if (!board[firstIndex] || !board[secondIndex]) break;
  }
  return moved;
}

function settlePlates(anchorIndex) {
  let totalMoved = 0;
  vacatedCells = new Set();
  mergedKindsByPlate = new Map();

  // First resolve every direct match touching the newly placed plate in a stable order.
  // Each transfer is partial when the receiver has limited room; no cake jumps a cell.
  for (const neighbor of neighbors(anchorIndex)) {
    if (!board[anchorIndex]) break;
    totalMoved += mergePair(anchorIndex, neighbor, anchorIndex);
  }

  // Then let other directly adjacent matching plates consolidate. Every successful
  // transfer makes the larger flavor group larger, so this settles without oscillation.
  for (let pass = 0; pass < board.length * CAKES.length; pass++) {
    let movedThisPass = 0;
    for (let index = 0; index < board.length; index++) {
      if (!board[index]) continue;
      for (const neighbor of neighbors(index)) {
        if (neighbor <= index || !board[neighbor]) continue;
        movedThisPass += mergePair(index, neighbor, -1);
      }
    }
    totalMoved += movedThisPass;
    if (!movedThisPass) break;
  }

  const split = splitMergedFlavors(anchorIndex);
  updateUnlocks();
  $('#score').textContent = score;
  if (score > best) {
    best = score;
    localStorage.setItem('cake-sort-best', best);
    $('#best').textContent = best;
  }
  return { moved: totalMoved, split };
}

function splitMergedFlavors(anchorIndex) {
  const order = [anchorIndex, ...board.map((_, index) => index).filter((index) => index !== anchorIndex)];
  let split = 0;
  for (const index of order) {
    const plate = board[index];
    if (!plate) continue;
    const groups = typeCounts(plate)
      .map((count, type) => ({ type, count }))
      .filter(({ type, count }) => count && mergedKindsByPlate.get(index)?.has(type))
      .sort((a, b) => b.count - a.count || a.type - b.type);
    if (groups.length < 2) continue;
    const spareCells = neighbors(index).filter((neighbor) => vacatedCells.has(neighbor) && board[neighbor] === null);
    if (!spareCells.length) continue;

    // Keep the largest merged flavor here; move the others into cells freed by this merge.
    for (const group of groups.slice(1)) {
      const destination = spareCells.shift();
      if (destination === undefined) break;
      removeSlices(plate, group.type, group.count);
      board[destination] = Array(group.count).fill(group.type);
      vacatedCells.delete(destination);
      split++;
    }
  }
  if (split) showToast('合流したケーキを種類ごとに分けました');
  return split;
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
  if (shared.every(() => placed.length === CAPACITY)) return '置いたお皿が満杯です';
  if (shared.every(({ full }) => full)) return 'となりのお皿が満杯です';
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
