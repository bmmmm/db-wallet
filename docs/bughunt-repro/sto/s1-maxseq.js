const { makeEnv, plain, persisted } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const w = makeEnv({ deviceKey: "devA" });
const S = w.dbWalletStorage, I = w.dbWalletImportV2, Sum = w.dbWalletSummary;
const storage = w.localStorage;
let wal = S.loadWallet("dora");
S.appendEvents(wal, [S.newEvent(wal, "d", 1)]);
const walletId = wal.walletId;
// crafted JSON import (same walletId, victim's deviceKey from its export), seq = MAX_SAFE_INTEGER
const big = Number.MAX_SAFE_INTEGER.toString(36);
const remote = { userId: "dora", walletId, v: 2, events: [{ id: "devA." + big, t: "g", n: 1, ts: Date.now() - 1000 }] };
console.log("import ->", I.importRemoteWallet(remote, {}));
for (let i = 0; i < 3; i++) {
  wal = S.loadWallet("dora");
  S.ensureDeviceSeq(wal);
  const ev = S.newEvent(wal, "d", 1);
  const ok = S.appendEvents(wal, [ev]);
  const p = persisted(storage, "dora");
  console.log(`booking ${i+1}: id=${ev.id} appendEvents=${ok} storedV=${p.v} storedEvents=${p.events.length} drinks=${p.events.filter(e=>e.t==="d").length}`);
}
const fin = S.loadWallet("dora");
console.log("loaded v=", fin.v, "ids=", plain(fin.events.map(e => e.id)));
const s = Sum.computeSummary ? Sum.computeSummary(fin) : null;
console.log("summary", plain(s && {total: s.total, unpaid: s.unpaid}));
console.log("events", JSON.stringify(plain(fin.events)));
// sync to device B via the JSON backup
const b = makeEnv({ deviceKey: "devB" });
const backup = plain(S.walletBackupData(fin, null));
b.dbWalletImportV2.importRemoteWallet(backup, {});
const onB = persisted(b.localStorage, "dora");
console.log("device B drinks:", onB.events.filter(e => e.t === "d").length, "of", fin.events.filter(e=>e.t==="d").length);
