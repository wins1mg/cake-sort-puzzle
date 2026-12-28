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
let mergePriorities = new WeakMap();
let plateLineages = new WeakMap();
let splitKindsHandled = new Set();
const plateIds = new WeakMap();
let nextPlateId = 1;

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
  orderedSlices.forEach((type, index) => {
    const slice = document.createElement('span');
    slice.className = `slice ${CAKES[type].className}`;
    const start = -90 + index * 60;
    const arc = Array.from({ length: 9 }, (_, point) => {
      const angle = (start + point * 7.5) * Math.PI / 180;
      const x = 50 + Math.cos(angle) * 50;
      const y = 50 + Math.sin(angle) * 50;
      return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
    });
    slice.style.clipPath = `polygon(50% 50%, ${arc.join(', ')}, 50% 50%)`;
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

function plateId(plate) {
  if (!plateIds.has(plate)) plateIds.set(plate, nextPlateId++);
  return plateIds.get(plate);
}

function finishPlateIfComplete(index, type) {
  if (board[index] && countType(board[index], type) === CAPACITY) {
    board[index] = null;
    vacatedCells.add(index);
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

function buildMergePriorities(anchorIndex) {
  mergePriorities = new WeakMap();
  plateLineages = new WeakMap();
  splitKindsHandled = new Set();
  const plates = board
    .map((plate, index) => plate ? { plate, index } : null)
    .filter(Boolean);
  for (const { plate } of plates) {
    mergePriorities.set(plate, Array(CAKES.length).fill(0));
    plateLineages.set(plate, plateId(plate));
  }

  for (let type = 0; type < CAKES.length; type++) {
    const ranked = plates
      .map(({ plate, index }) => ({ plate, index, count: countType(plate, type), tie: Math.random() }))
      .sort((a, b) => {
        if (a.index === anchorIndex) return b.index === anchorIndex ? 0 : -1;
        if (b.index === anchorIndex) return 1;
        return b.count - a.count || a.tie - b.tie;
      });
    ranked.forEach(({ plate }, rank) => {
      mergePriorities.get(plate)[type] = ranked.length - rank;
    });
  }
}

function mergePriority(index, type) {
  return mergePriorities.get(board[index])?.[type] || 0;
}

function mergePass(anchorIndex, anchorPlate) {
  let moved = 0;
  for (let type = 0; type < CAKES.length; type++) {
    const remaining = new Set(board
      .map((plate, index) => plate && countType(plate, type) ? index : null)
      .filter((index) => index !== null));

    while (remaining.size) {
      const start = remaining.values().next().value;
      const component = new Set([start]);
      const pending = [start];
      remaining.delete(start);
      for (let cursor = 0; cursor < pending.length; cursor++) {
        for (const neighbor of neighbors(pending[cursor])) {
          if (!remaining.has(neighbor)) continue;
          remaining.delete(neighbor);
          component.add(neighbor);
          pending.push(neighbor);
        }
      }

      const root = board[anchorIndex] === anchorPlate && component.has(anchorIndex)
        ? anchorIndex
        : [...component].reduce((best, index) => {
            const priority = mergePriority(index, type);
            const bestPriority = mergePriority(best, type);
            return priority > bestPriority ||
              (priority === bestPriority && plateId(board[index]) < plateId(board[best])) ? index : best;
          });

      // Measure each plate's shortest distance to the root. Consider every
      // adjacent edge that moves closer, not just one spanning-tree route;
      // a full branch can then be bypassed through another open branch.
      const distance = new Map([[root, 0]]);
      const queue = [root];
      for (let cursor = 0; cursor < queue.length; cursor++) {
        const current = queue[cursor];
        for (const neighbor of neighbors(current)) {
          if (!component.has(neighbor) || distance.has(neighbor)) continue;
          distance.set(neighbor, distance.get(current) + 1);
          queue.push(neighbor);
        }
      }
      const edges = [];
      for (const donor of component) {
        for (const receiver of neighbors(donor)) {
          if (!component.has(receiver) || distance.get(donor) <= distance.get(receiver)) continue;
          edges.push({ donor, receiver, depth: distance.get(donor) });
        }
      }
      edges.sort((a, b) => b.depth - a.depth || a.donor - b.donor || a.receiver - b.receiver);
      for (const edge of edges) {
        if (!board[edge.donor] || !board[edge.receiver]) continue;
        if (!countType(board[edge.donor], type) || !countType(board[edge.receiver], type)) continue;
        moved += transferType(edge.donor, edge.receiver, type);
      }
    }
  }
  return moved;
}

function settlePlates(anchorIndex) {
  const anchorPlate = board[anchorIndex];
  let totalMoved = 0;
  let totalSplit = 0;
  vacatedCells = new Set();
  mergedKindsByPlate = new Map();
  buildMergePriorities(anchorIndex);

  // Resolve connected same-flavor groups from their outer plates inward.
  // Repeat after clears and mixed-flavor splits change the board.
  while (true) {
    const movedThisPass = mergePass(anchorIndex, anchorPlate);
    totalMoved += movedThisPass;
    // Let every currently reachable same-flavor merge finish before splitting
    // a mixed receiver into newly opened neighboring cells.
    if (movedThisPass) continue;

    const splitThisPass = splitMergedFlavors(anchorIndex);
    totalSplit += splitThisPass;
    if (!splitThisPass) break;
  }

  updateUnlocks();
  $('#score').textContent = score;
  if (score > best) {
    best = score;
    localStorage.setItem('cake-sort-best', best);
    $('#best').textContent = best;
  }
  return { moved: totalMoved, split: totalSplit };
}

function splitMergedFlavors(anchorIndex) {
  const order = [anchorIndex, ...board.map((_, index) => index).filter((index) => index !== anchorIndex)];
  let split = 0;
  for (const index of order) {
    const plate = board[index];
    if (!plate) continue;
    const groups = typeCounts(plate)
      .map((count, type) => ({ type, count }))
      .filter(({ count }) => count)
      .sort((a, b) => b.count - a.count || a.type - b.type);
    const mergedGroups = groups.filter(({ type }) => mergedKindsByPlate.get(index)?.has(type));
    if (!mergedGroups.length || groups.length < 2) continue;
    const spareCells = neighbors(index).filter((neighbor) => vacatedCells.has(neighbor) && board[neighbor] === null);
    if (!spareCells.length) continue;

    // Keep the largest flavor that actually merged here. Separate every other
    // flavor, including slices that arrived on the newly placed mixed plate.
    const primaryType = [...mergedGroups].sort((a, b) => b.count - a.count || a.type - b.type)[0].type;
    const candidates = groups
      .filter(({ type }) => type !== primaryType &&
        !splitKindsHandled.has(`${plateLineages.get(plate)}:${type}`))
      .map((group) => {
        let completionPriority = 0;
        for (const destination of spareCells) {
          for (const neighbor of neighbors(destination)) {
            if (neighbor === index || !board[neighbor]) continue;
            if (!countType(board[neighbor], group.type)) continue;
            const amount = Math.min(group.count, CAPACITY - board[neighbor].length);
            if (amount > 0) {
              completionPriority = Math.max(completionPriority,
                countType(board[neighbor], group.type) + amount >= CAPACITY ? 100 : 1);
            }
          }
        }
        return { ...group, completionPriority };
      })
      .sort((a, b) => b.completionPriority - a.completionPriority || b.count - a.count || a.type - b.type);

    for (const group of candidates) {
      if (!spareCells.length) break;
      const destinationIndex = spareCells.findIndex((destination) =>
        neighbors(destination).some((neighbor) => neighbor !== index && board[neighbor] &&
          countType(board[neighbor], group.type) && board[neighbor].length < CAPACITY));
      const destination = spareCells.splice(destinationIndex >= 0 ? destinationIndex : 0, 1)[0];
      if (destination === undefined) break;
      removeSlices(plate, group.type, group.count);
      const separatedPlate = Array(group.count).fill(group.type);
      board[destination] = separatedPlate;
      plateLineages.set(separatedPlate, plateLineages.get(plate));
      vacatedCells.delete(destination);
      mergedKindsByPlate.get(index)?.delete(group.type);
      splitKindsHandled.add(`${plateLineages.get(plate)}:${group.type}`);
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
