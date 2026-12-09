// A migrated v1 edit (oid, hash seq) + a later compact edit of the same entry:
// device A shows the new edit, device B (binary i2u import) shows the old one.
const { makeEnv, makeStorage, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const T = Date.UTC(2026, 0, 5, 12, 0, 0);
const L = (i) => `legacydev-${T + i * 60000}-r${i}`;
const storageA = makeStorage();
storageA.setItem("db-wallet:vera", JSON.stringify({
  userId: "vera", walletId: "AAAAAAAAAAAAAAAA", v: 1, seq: {},
  events: [
    { id: L(0), t: "d", n: 3, ts: T },
    { id: L(2), t: "d", n: 5, ts: T + 120000, supersedes: L(0) },
  ], actionCodes: [], devices: [],
}));
const A = makeEnv({ storage: storageA, deviceKey: "devA" });
const SA = A.dbWalletStorage;
const wA = SA.loadWallet("vera");
const root = wA.events.find((e) => e.oid === L(0)).id;
const ed = SA.newEvent(wA, "d", 1, { supersedes: root });
SA.appendEvents(wA, [ed]);
const sum = (w, wal) => { const s = plain(w.dbWalletSummary.computeSummary(plain(wal))); return { total: s.total, unpaid: s.unpaid }; };
console.log("A events", plain(SA.loadWallet("vera").events).map((e) => `${e.id} n=${e.n} sup=${e.supersedes||""} oid=${e.oid||""}`));
console.log("A summary (user edited to 1):", sum(A, SA.loadWallet("vera")));
const bytes = A.dbWalletImportV2.encodeImportV2Bytes(SA.loadWallet("vera"), "Nord Glow");
const B = makeEnv({ deviceKey: "devB" });
const remote = B.dbWalletImportV2.decodeImportV2Bytes(B.dbWalletHelpers.base64UrlDecodeBytes(A.dbWalletHelpers.base64UrlEncodeBytes(bytes)));
const uid = B.dbWalletImportV2.importRemoteWallet(remote, {});
const wB = B.dbWalletStorage.loadWallet(uid);
console.log("B summary after i2u import:", sum(B, wB));
// B edits the entry to 2: does it take?
const SB = B.dbWalletStorage;
SB.appendEvents(wB, [SB.newEvent(wB, "d", 2, { supersedes: root })]);
console.log("B summary after B edits to 2:", sum(B, SB.loadWallet(uid)));
