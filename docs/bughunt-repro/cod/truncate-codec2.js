// An i2u link of a wallet WITHOUT tombstones (codec 2, with ck trailer), cut
// after every character: which cuts import without an error, and what is lost?
const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const T = Date.UTC(2026, 10, 1, 18, 0, 0);
(async () => {
  const w = makeEnv({ deviceKey: "devA" });
  const I = w.dbWalletImportV2, H = w.dbWalletHelpers;
  const wallet = {
    userId: "anna", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2, seq: { devA: 4 },
    events: [
      { id: "devA.1", t: "d", n: 2, ts: T },
      { id: "devA.2", t: "d", n: 1, ts: T + 60000 },
      { id: "devA.3", t: "d", n: 4, ts: T + 120000, supersedes: "devA.1" },
      { id: "devA.4", t: "p", ts: T + 180000 },
    ],
    actionCodes: [{ id: "c1", label: "Bier", amount: 1, type: "d", key: "k".repeat(18), createdAt: T, updatedAt: T }],
    globalActionCodes: [{ id: "global:g1", label: "Runde", amount: 2, type: "d", createdAt: T, updatedAt: T, scope: "global" }],
    deletedActionCodes: { old1: T },
    devices: [{ deviceKey: "devA", symbol: null, lastSeenAt: T }],
  };
  const bytes = I.encodeImportV2Bytes(wallet, "Nord Glow");
  console.log("codec", bytes[3], "len", bytes.length);
  const token = H.base64UrlEncodeBytes(bytes);
  const full = plain((await I.parseImportHashPayload("i2u:" + token)).remote);
  const desc = (r) => `events=${r.events.length} sup=${r.events.filter((e) => e.supersedes).length} ac=${(r.actionCodes || []).length} gc=${(r.globalActionCodes || []).length} dc=${Object.keys(r.deletedActionCodes || {}).length} dv=${(r.devices || []).length}`;
  console.log("full:", desc(full));
  const sum = (ev) => { const s = w.dbWalletSummary.computeSummary({ events: plain(ev) }); return `unpaid=${s.unpaid} total=${s.total}`; };
  console.log("full summary", sum(full.events));
  for (let cut = token.length - 1; cut > 4; cut--) {
    try {
      const r = plain((await I.parseImportHashPayload("i2u:" + token.slice(0, cut))).remote);
      console.log(`cut ${cut}/${token.length} ACCEPTED: ${desc(r)} ${sum(r.events)}`);
    } catch (e) { /* refused */ }
  }
})();
