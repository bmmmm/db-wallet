const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const T = Date.UTC(2026, 10, 1, 18, 0, 0);
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const w = makeEnv({ deviceKey: "devA" });
const I = w.dbWalletImportV2, H = w.dbWalletHelpers;
const wallet = {
  userId: "anna", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2, seq: { devA: 6 },
  events: [
    { id: "devA.1", t: "d", n: 2, ts: T }, { id: "devB.1", t: "g", n: 10, ts: T + 60000 },
    { id: "devA.3", t: "d", n: 4, ts: T + 120000, supersedes: "devA.1" }, { id: "devA.4", t: "p", ts: T + 180000 },
    { id: "devA.5", t: "x", ref: "devB.1", ts: T + 240000 }, { id: "legacy-1-x", t: "d", n: 1, ts: T - 1e6 },
  ],
  actionCodes: [{ id: "c1", label: "Bier", amount: 1, type: "d", key: "k".repeat(18), createdAt: T, updatedAt: T }],
  globalActionCodes: [{ id: "global:g1", label: "Runde", amount: 2, type: "d", createdAt: T, updatedAt: T, scope: "global" }],
  deletedActionCodes: { old1: T }, devices: [{ deviceKey: "devA", symbol: null, lastSeenAt: T }],
};
const base = I.encodeImportV2Bytes(wallet, "Nord Glow");
const body = base.slice(0, base.length - 7);
const reseal = (b) => { const s = Number(H.fnv1a64(b) & 0xffffffffn); return new Uint8Array([...b, 99, 107, 1, (s >>> 24) & 255, (s >>> 16) & 255, (s >>> 8) & 255, s & 255]); };
const stats = {}; let slow = 0; const odd = [];
for (let k = 0; k < 20000; k++) {
  const b = Array.from(body);
  const m = 1 + Math.floor(rnd() * 3);
  for (let j = 0; j < m; j++) { const p = 4 + Math.floor(rnd() * (b.length - 4)); const r = rnd(); if (r < 0.6) b[p] = Math.floor(rnd() * 256); else if (r < 0.8) b.splice(p, 1); else b.splice(p, 0, 0xff, 0xff, 0xff, 0x7f); }
  const bytes = reseal(b);
  const t0 = Date.now();
  let res;
  try {
    const remote = I.decodeImportV2Bytes(bytes);
    res = "ok";
    try { const built = I.buildImportedWallet(remote); w.dbWalletSummary.computeSummary(built.wallet); I.encodeImportV2Bytes(built.wallet, "x"); }
    catch (e) { res = "BUILD/REENCODE THROW " + e.message; if (odd.length < 8) odd.push([res, H.base64UrlEncodeBytes(bytes)]); }
  } catch (e) { res = e.code ? "code:" + e.code : "NOCODE:" + e.constructor.name + ":" + e.message; if (!e.code && odd.length < 8) odd.push([res, H.base64UrlEncodeBytes(bytes)]); }
  const dt = Date.now() - t0; if (dt > 200) slow++;
  stats[res] = (stats[res] || 0) + 1;
}
console.log(stats, "slow", slow); for (const o of odd) console.log(o);
