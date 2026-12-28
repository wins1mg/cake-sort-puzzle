const SIZE = 5, CAP = 6;
const CAKES = ["🍓","🍫","🍋","🍇","🍰","🧁"];
let board = Array(SIZE*SIZE).fill(null), trays = [], selectedTray = null, score = 0, over = false;
let best = Number(localStorage.getItem('cake-sort-best') || 0);
const $ = s => document.querySelector(s), boardEl=$('#board'), traysEl=$('#trays');
$('#best').textContent = best;
function randomPiece(){return {type:Math.floor(Math.random()*CAKES.length), count:1+Math.floor(Math.random()*3)}}
function newTrays(){trays=[randomPiece(),randomPiece(),randomPiece()];selectedTray=null;renderTrays()}
function renderBoard(){boardEl.innerHTML='';board.forEach((p,i)=>{const c=document.createElement('button');c.className='cell '+(p?'occupied':'empty');c.setAttribute('role','gridcell');c.setAttribute('aria-label',p?`${CAKES[p.type]} ${p.count}こ`:`空きマス ${i+1}`);if(selectedTray!==null&&!p)c.classList.add('selected-target');if(p)c.innerHTML=`<span class="plate"><span class="cake-emoji">${CAKES[p.type]}</span><span class="count">${p.count}</span></span>`;c.addEventListener('click',()=>place(i));boardEl.append(c)})}
function renderTrays(){traysEl.innerHTML='';trays.forEach((p,i)=>{const b=document.createElement('button');b.className='tray'+(selectedTray===i?' selected':'')+(!p?' used':'');b.setAttribute('aria-label',p?`${CAKES[p.type]} ${p.count}こ のお皿`:'使用済み');if(p)b.innerHTML=`<span class="tray-inner"><span class="plate"><span class="cake-emoji">${CAKES[p.type]}</span><span class="count">${p.count}</span></span></span>`;b.addEventListener('click',()=>{if(!p||over)return;selectedTray=selectedTray===i?null:i;renderTrays();renderBoard()});traysEl.append(b)})}
function neighbors(i){const r=Math.floor(i/SIZE),c=i%SIZE;return [[r-1,c],[r+1,c],[r,c-1],[r,c+1]].filter(([y,x])=>y>=0&&y<SIZE&&x>=0&&x<SIZE).map(([y,x])=>y*SIZE+x)}
function showToast(t){const el=$('#toast');el.textContent=t;el.classList.remove('show');void el.offsetWidth;el.classList.add('show')}
function place(i){if(over||selectedTray===null||board[i])return;const piece=trays[selectedTray];if(!piece)return;board[i]={...piece};trays[selectedTray]=null;selectedTray=null;renderBoard();renderTrays();settle(i);if(trays.every(x=>!x))setTimeout(()=>{newTrays();if(!hasMove())gameOver()},320);else if(!hasMove())setTimeout(gameOver,320)}
function settle(start){let queue=[start],seen=new Set(),cleared=0;while(queue.length){const i=queue.shift();if(seen.has(i)||!board[i])continue;seen.add(i);let p=board[i];for(const n of neighbors(i)){if(board[n]&&board[n].type===p.type){const space=CAP-p.count, moved=Math.min(space,board[n].count);p.count+=moved;board[n].count-=moved;if(board[n].count===0)board[n]=null;if(p.count===CAP){board[i]=null;score+=100;cleared++;for(const k of neighbors(i))if(board[k])queue.push(k);break}}} }
if(cleared){score+=Math.max(0,cleared-1)*50;showToast(cleared>1?`COMBO ×${cleared}!`:'完成！')}$('#score').textContent=score;if(score>best){best=score;localStorage.setItem('cake-sort-best',best);$('#best').textContent=best}renderBoard()}
function hasMove(){return board.some(x=>!x)}
function gameOver(){if(over)return;over=true;$('#finalScore').textContent=score;$('#overDialog').showModal()}
function reset(){board=Array(SIZE*SIZE).fill(null);score=0;over=false;$('#score').textContent='0';$('#overDialog').close();newTrays();renderBoard()}
$('#resetBtn').addEventListener('click',()=>{if(score>0&&!over&&!confirm('ゲームを最初からやり直しますか？'))return;reset()});$('#helpBtn').addEventListener('click',()=>$('#helpDialog').showModal());$('.dialog-close').addEventListener('click',()=>$('#helpDialog').close());$('#gotIt').addEventListener('click',()=>$('#helpDialog').close());$('#playAgain').addEventListener('click',reset);
newTrays();renderBoard();
