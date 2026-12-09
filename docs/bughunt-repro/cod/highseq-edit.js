// An imported edit with seq >= 2^40 (crafted, or a migrated edit whose oid the
// binary codec dropped) can never be overridden by a local edit.
const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const T = Date.UTC(2026, 10, 1, 18, 0, 0);
const B = makeEnv({ deviceKey: "devB" });
const I = B.dbWalletImportV2, S = B.dbWalletStorage;
const big = (2 ** 41).toString(36);
const uid = I.importRemoteWallet({ userId: "anna", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2,
  events: [{ id: "devA.1", t: "d", n: 2, ts: T }, { id: "devA." + big, t: "d", n: 9, ts: T, supersedes: "devA.1" }] }, {});
const w = S.loadWallet(uid);
const sum = () => plain(B.dbWalletSummary.computeSummary(S.loadWallet(uid))).unpaid;
console.log("after import unpaid", sum());
S.appendEvents(w, [S.newEvent(w, "d", 1, { supersedes: "devA.1" })]);
console.log("after local edit to 1, unpaid", sum(), plain(S.loadWallet(uid).events).map((e) => e.id));
