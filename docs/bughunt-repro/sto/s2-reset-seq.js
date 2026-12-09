const { makeEnv, makeStorage, plain, persisted } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const { makeActionsCtx } = require(require("path").resolve(__dirname, "../../..") + "/tests/actions-ctx.js");
const storage = makeStorage();
const A = makeEnv({ storage, deviceKey: "devA" });
const B = makeEnv({ storage });
const SA = A.dbWalletStorage, SB = B.dbWalletStorage;
const wA = SA.loadWallet("dora");
SA.appendEvents(wA, [SA.newEvent(wA, "d", 1), SA.newEvent(wA, "d", 1)]); // devA.1, devA.2
const wB = SB.loadWallet("dora"); SB.ensureDeviceSeq(wB);
for (let i = 0; i < 3; i++) SB.appendEvents(wB, [SB.newEvent(wB, "d", 1)]); // devA.3..5 by tab B
console.log("stored before reset:", plain(persisted(storage, "dora").events.map(e => e.id)));
// Tab A (never saved since) resets
const { ctx, state } = makeActionsCtx(A, wA);
A.dbWalletActions.resetWallet(ctx);
const r = persisted(storage, "dora");
console.log("after reset: walletId changed", r.walletId !== wA.walletId, "seq", JSON.stringify(r.seq));
const n = state.wallet;
const ev = SA.newEvent(n, "d", 1);
SA.appendEvents(n, [ev]);
console.log("first id after reset:", ev.id, "(was already issued before the reset: devA.3)");
