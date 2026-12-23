// 덱을 잠가서 사이트의 p/ 폴더에 넣는다. 쓰는 법: NYANGKI_KEY=<열쇠> node lock.mjs <사이트 폴더> 덱.json [덱2.json …]
// 이미 있는 덱은 내용이 바뀌었을 때만 새로 잠근다. 열쇠와 원래 덱 파일은 저장소에 넣지 않는다.
import fs from 'fs'; import crypto from 'crypto'; import zlib from 'zlib';
const [dir, ...files] = process.argv.slice(2), key = Buffer.from(process.env.NYANGKI_KEY || '', 'base64url'), P = dir + '/p/';
if (key.length !== 32 || !files.length) throw Error('열쇠(32바이트)와 덱 파일이 필요해요');
fs.mkdirSync(P, { recursive: true });
const seal = (name, o) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from(name)); fs.writeFileSync(P + name + '.bin', Buffer.concat([iv, c.update(zlib.deflateRawSync(JSON.stringify(o), { level: 9 })), c.final(), c.getAuthTag()])); return name; };
const open = name => { const b = fs.readFileSync(P + name + '.bin'), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAAD(Buffer.from(name)); d.setAuthTag(b.subarray(-16)); return JSON.parse(zlib.inflateRawSync(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]))); };
const rnd = () => crypto.randomBytes(12).toString('hex'), list = fs.existsSync(P + 'list.bin') ? open('list') : [];
for (const f of files) {
  const s = JSON.parse(fs.readFileSync(f)), ds = Object.values(s.decks); if (s.app !== 'nyangki' || ds.length !== 1) throw Error(f + ': 덱이 하나인 냥키 파일이 아니에요');
  const d = ds[0], h = crypto.createHash('sha256').update(JSON.stringify([s.decks, s.cards, s.imgs])).digest('hex'), old = list.find(x => x.id === d.id);
  if (old?.h === h) { console.log(d.name, '그대로'); continue; }
  for (const x of Object.values(s.cards)) for (const k of ['first', 'n', 'ct', 'lastWrong', 'cleared', 'pick']) delete x[k];   // 공부 기록은 빼고 새 카드로
  for (const x of Object.values(s.cards)) Object.assign(x, { st: 0, iv: 0, ef: 2.5, due: 0, wrong: 0, right: 0, streak: 0, u: d.c });
  const figs = []; let part = {}, z = 0; const put = () => { if (z) figs.push({ f: seal(rnd(), part), ids: Object.keys(part) }); part = {}; z = 0; };
  for (const x of Object.values(s.imgs || {})) { part[x.id] = x; if ((z += x.d.length) > 3e6) put(); } put();
  const e = { id: d.id, name: d.name, v: (old?.v || 0) + 1, h, n: Object.keys(s.cards).length, f: seal(rnd(), { decks: s.decks, cards: s.cards }), figs };
  if (old) { for (const x of [old.f, ...old.figs.map(g => g.f)]) fs.rmSync(P + x + '.bin', { force: true }); list[list.indexOf(old)] = e; } else list.push(e);
  console.log(d.name, e.n + '장', figs.length + '묶음');
}
seal('list', list);
const use = new Set(['list', ...list.flatMap(e => [e.f, ...e.figs.map(g => g.f)])]); console.log('남는 파일', fs.readdirSync(P).filter(x => !use.has(x.slice(0, -4))));
