import http from 'node:http';
import { roomQr } from './room-qr.js';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const bank = JSON.parse(await readFile(new URL('./bank.json', import.meta.url)));
const publicDir = new URL('./public/', import.meta.url);
const rooms = new Map();
const roomAge = 4 * 60 * 60 * 1000;
const colors = ['Copper', 'Indigo', 'Amber', 'Silver', 'Golden', 'Jade', 'Coral', 'Ruby', 'Violet', 'Cobalt'];
const animals = ['Fox', 'Hawk', 'Otter', 'Owl', 'Wolf', 'Lynx', 'Swift', 'Puma', 'Robin', 'Raven'];
const aliases = colors.flatMap(c => animals.map(a => c + ' ' + a));

function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function round(q) {
  const { id, group, label, prop, prompt, why, term } = q;
  const choices = shuffled([term, ...q.wrong]);
  return { id, group, label, prop, prompt, choices, correct: choices.indexOf(term), why };
}
function deck(count) {
  const groups = [...new Set(bank.map(q => q.group))].map(g => shuffled(bank.filter(q => q.group === g)));
  const result = [];
  while (result.length < count) {
    for (const pool of shuffled(groups.filter(pool => pool.length))) {
      result.push(round(pool.pop()));
      if (result.length === count) break;
    }
  }
  return result;
}
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
function makeRoom(count) {
  if (![6, 12, 30].includes(count)) fail(400, 'Choose 6, 12, or 30 clues.');
  if (rooms.size >= 500) fail(503, 'All rooms are busy. Try again later.');
  let code;
  do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
  const room = { code, host: randomUUID(), queue: deck(count), phase: 'lobby', index: -1,
    stamps: 0, players: new Map(), names: shuffled(aliases), touched: Date.now() };
  rooms.set(code, room);
  return room;
}
function rank(room) {
  const rows = [...room.players.values()].map(({name, score}) => ({name, score})).sort((a,b) => b.score-a.score || a.name.localeCompare(b.name));
  let last = -1, place = 0;
  return rows.map((p,i) => {
    if (p.score !== last) { last = p.score; place = i + 1; }
    return {...p, place};
  });
}
function answerFor(p, i) { return p.answers.get(i); }
function view(room, token) {
  const host = token === room.host, p = room.players.get(token);
  if (!host && !p) fail(403, 'This device has no pass for that room.');
  const q = room.queue[room.index];
  const rows = [...room.players.values()];
  const answered = rows.filter(x => x.answers.has(room.index)).length;
  const reveal = room.phase === 'reveal';
  const done = room.phase === 'done';
  const standings = (reveal || done) ? rank(room) : [];
  const s = {code:room.code, phase:room.phase, index:room.index, total:room.queue.length,
    players:rows.length, answered, stamps:room.stamps, role:host?'host':'player'};
  if (room.phase === 'lobby') s.roster = rows.map(x => x.name);
  if (q && !done) {
    const {correct,why,...visible} = q;
    s.q = visible;
    if (reveal) Object.assign(s.q,{correct,why});
  }
  if (reveal || done) s.leaders = standings.filter(x => x.place <= 3);
  if (reveal) {
    s.correctCount = rows.filter(x => answerFor(x,room.index)?.choice === q.correct).length;
    s.stamped = 2*s.correctCount >= rows.length;
  }
  if (p) {
    s.me = { name:p.name, score:p.score, boost:p.boost, answer:answerFor(p,room.index) ?? null };
    if (done) {
      s.me.place = standings.find(x => x.name === p.name).place;
      s.me.review = room.queue.filter((q,i) => answerFor(p,i)?.choice !== q.correct)
        .map(q => ({term:q.choices[q.correct], why:q.why, group:q.group}));
    }
  }
  return s;
}
function join(room, key) {
  if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/i.test(key) || key === room.host) fail(400,'Try joining again.');
  if (room.players.has(key)) return;
  if (room.phase !== 'lobby') fail(409, 'The shift has started. Join the next game or try solo study.');
  if (room.players.size >= 100) fail(409, 'This room is full.');
  room.players.set(key, {name:room.names.pop(), score:0, boost:true, answers:new Map()});
}
function advance(room, body) {
  if (body.index !== room.index || body.phase !== room.phase) return;
  if (!room.players.size) fail(409, 'Wait for a player to join.');
  if (room.phase === 'question') {
    const q = room.queue[room.index];
    let correct = 0;
    for (const p of room.players.values()) {
      const a = answerFor(p,room.index);
      if (a?.choice === q.correct) { correct++; p.score += a.boost ? 200 : 100; }
    }
    if (2 * correct >= room.players.size) room.stamps++;
    room.phase = 'reveal';
  } else if (room.phase === 'lobby' || room.phase === 'reveal') {
    if (room.index + 1 === room.queue.length) room.phase = 'done';
    else { room.index++; room.phase = 'question'; }
  }
}
function submit(room, p, body) {
  if (!p) fail(403, 'A player pass is required.');
  if (body.index !== room.index || room.phase !== 'question') fail(409,'This clue has closed.');
  if (p.answers.has(room.index)) return;
  if (![0,1,2].includes(body.choice)) fail(400,'Choose one answer.');
  const boost = body.boost === true && p.boost;
  if (boost) p.boost = false;
  p.answers.set(room.index, {choice:body.choice, boost});
}
async function bodyJSON(req) {
  const chunks = [];
  let size = 0;
  for await (const piece of req) {
    size += piece.length;
    if (size > 2048) fail(413,'Request too large.');
    chunks.push(piece);
  }
  try { const b = JSON.parse(Buffer.concat(chunks)); if (b && typeof b === 'object') return b; }
  catch {}
  fail(400, 'Invalid request.');
}
const mime = {html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',jpg:'image/jpeg'};
const staticFiles = new Set(['index.html','app.js','style.css','groups.json', ...[...new Set(bank.map(q=>q.group))].map(g=>'photos/'+g+'.jpg')]);
export function createServer() {
  return http.createServer(async (req,res) => {
    function json(status, data) {
      res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(data));
    }
    try {
      const path = new URL(req.url,'http://localhost').pathname;
      if (req.method === 'GET' && path === '/health') return json(200,{ok:true});
      if (req.method === 'GET' && path === '/api/practice') return json(200,bank.map(round));
      if (path === '/api/rooms' && req.method === 'POST') {
        const room = makeRoom((await bodyJSON(req)).count);
        return json(201,{code:room.code,token:room.host});
      }
      const qr = path.match(/^\/join-qr\/(\d{6})\.svg$/);
      if (qr && req.method === 'GET' && rooms.has(qr[1])) {
        const protocol = new URL(req.url,'http://localhost').searchParams.get('secure') === 'yes' ? 'https:' : 'http:';
        const joinUrl = new URL('/?room=' + qr[1], protocol + '//' + req.headers.host);
        const svg = roomQr(joinUrl.href);
        res.writeHead(200, {'Content-Type':'image/svg+xml', 'Cache-Control':'private, max-age=3600'});
        return res.end(svg);
      }
      const match = path.match(/^\/api\/rooms\/(\d{6})(?:\/(join|advance|answer))?$/);
      if (match) {
        const [,code,action] = match, room = rooms.get(code);
        if (!room) fail(404,'Room not found. Check the code or start a new shift.');
        const key = req.headers.authorization?.replace(/^Bearer /,'');
        if (req.method === 'POST' && action === 'join') {
          await bodyJSON(req); join(room,key);
        } else if (req.method === 'POST' && action === 'advance') {
          if (key !== room.host) fail(403,'Only the host can move the game.');
          advance(room, await bodyJSON(req));
        } else if (req.method === 'POST' && action === 'answer') {
          const body = await bodyJSON(req);
          submit(room,room.players.get(key),body);
        } else if (req.method !== 'GET' || action) fail(405,'Method not available.');
        const state = view(room,key);
        room.touched = Date.now();
        return json(200,state);
      }
      const file = path === '/' ? 'index.html' : path.slice(1);
      if (req.method !== 'GET' || !staticFiles.has(file)) fail(404,'Page not found.');
      res.writeHead(200,{'Content-Type':mime[file.split('.').pop()], 'Cache-Control':file.endsWith('.jpg')?'public, max-age=86400':'no-cache'});
      res.end(await readFile(new URL(file,publicDir)));
    } catch(e) {
      if (!res.headersSent) json(e.status || 500,{error:e.status ? e.message : 'Something went wrong. Try again.'});
      else res.end();
    }
  });
}
setInterval(() => {
  for (const [code,room] of rooms) if (Date.now()-room.touched > roomAge) rooms.delete(code);
}, 60000).unref();
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer().listen(Number(process.env.PORT || 3000),'0.0.0.0',()=>console.log('Shift Change is ready.'));
}
