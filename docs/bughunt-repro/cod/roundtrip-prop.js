const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
let seed = Number(process.argv[2] || 1);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const T0 = Date.UTC(2026, 10, 1, 18, 0, 0);
const w = makeEnv({ deviceKey: "devZ" });
const I = w.dbWalletImportV2, H = w.dbWalletHelpers;
const sumOf = (events) => { const s = plain(w.dbWalletSummary.computeSummary({ events: plain(events) })); return JSON.stringify({ u: s.unpaid, c: s.credit, t: s.total, perDay: s.perDay, vis: (s.visibleEvents||[]).map(e=>e.id) }); };
let fails = 0;
for (let iter = 0; iter < 400; iter++) {
  const devs = ["devA", "devB", "dev-C", "d_D"];
  const seq = {}; const events = []; const roots = []; const allIds = [];
  const mint = (d) => { seq[d] = (seq[d] || 0) + 1 + (rnd() < 0.05 ? 40 : 0); return `${d}.${seq[d].toString(36)}`; };
  const n = 1 + Math.floor(rnd() * 25);
  for (let i = 0; i < n; i++) {
    const d = pick(devs);
    const ts = T0 + Math.floor(rnd() * 5) * 60000 + Math.floor(rnd() * 60000);
    const r = rnd();
    if (r < 0.45 || roots.length === 0) {
      const t = pick(["d", "d", "g", "s", "p"]);
      const id = mint(d);
      const e = { id, t, ts }; if (t !== "p") e.n = 1 + Math.floor(rnd() * 5);
      events.push(e); roots.push(id); allIds.push(id);
    } else if (r < 0.7) {
      const root = pick(roots); const orig = events.find((e) => e.id === root);
      if (orig.t === "p") continue;
      const id = mint(d);
      events.push({ id, t: orig.t, n: 1 + Math.floor(rnd() * 5), ts: rnd() < 0.5 ? orig.ts : ts, supersedes: root }); allIds.push(id);
    } else {
      const id = mint(d);
      events.push({ id, t: "x", ref: rnd() < 0.8 || allIds.length === 0 ? pick(roots) : pick(allIds), ts }); allIds.push(id);
    }
  }
  const wallet = { userId: "x", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2, seq, events, actionCodes: [], devices: [] };
  let dec;
  try { dec = I.decodeImportV2Bytes(I.encodeImportV2Bytes(wallet, "Nord Glow")); } catch (e) { console.log("THROW", iter, e.message); fails++; continue; }
  const ids1 = events.map((e) => e.id).sort().join(","), ids2 = plain(dec.events).map((e) => e.id).sort().join(",");
  const s1 = sumOf(events), s2 = sumOf(dec.events);
  if (ids1 !== ids2 || s1 !== s2) { fails++; if (fails < 4) { console.log("MISMATCH iter", iter, ids1 === ids2 ? "" : "ids", "\n", s1, "\n", s2, "\n", JSON.stringify(events)); } }
}
console.log("fails", fails);
