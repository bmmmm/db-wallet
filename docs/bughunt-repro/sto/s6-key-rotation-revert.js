const { makeEnv, makeStorage, plain, persisted } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const storage = makeStorage();
const A = makeEnv({ storage, deviceKey: "devA" });
const B = makeEnv({ storage });
const SA = A.dbWalletStorage, SB = B.dbWalletStorage, AC = A.dbWalletActionCodes;
let wA = SA.loadWallet("dora"); SA.saveWallet(wA);
const created = AC.createActionCode(wA, { scope: "local", type: "d", amount: 1, label: "Bier" });
wA = created.wallet; SA.saveWallet(wA);
const codeId = created.code.id, oldKey = created.code.key;
// tab B (e.g. a wallet.html page restored from the back/forward cache) holds this state
const wB = SB.loadWallet("dora");
// tab A revokes the leaked QR: edit = key rotation
const edited = AC.editActionCode(wA, codeId, { scope: "local", type: "d", amount: 2, label: "Bier" });
wA = edited.wallet; SA.saveWallet(wA);
const newKey = persisted(storage, "dora").actionCodes[0].key;
console.log("after rotation: stored key changed =", newKey !== oldKey);
// stale tab B books one drink
console.log("B books:", SB.appendEvents(wB, [SB.newEvent(wB, "d", 1)]));
const after = persisted(storage, "dora").actionCodes.find(c => c.id === codeId);
console.log("after B's save: stored key === OLD (revoked) key:", after.key === oldKey, "| amount", after.amount);
// does the old QR book again? (#ac: payload with the old key)
const C = makeEnv({ storage });
const ok = C.dbWalletImportV2.bookActionCode
  ? (() => { try { return plain((C.dbWalletImportV2.bookActionCode("dora", { codeId, key: oldKey }), persisted(storage, "dora").events.length)); } catch (e) { return "err " + e.message; } })()
  : "n/a";
console.log("bookActionCode with old key:", JSON.stringify(ok));
