// A deleted code returns once 50 newer deletions pushed it out of the list.
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, plain } = require(R + "harness.js");
const A = makeEnv({ deviceKey: "devA" });
A.dbWalletHelpers.notify = () => {};
const S = A.dbWalletStorage, AC = A.dbWalletActionCodes, I = A.dbWalletImportV2;
const t0 = Date.now() - 10 * 86400e3;
let x = S.loadWallet("max");
const made = AC.createActionCode(x, { scope: "local", type: "g", amount: 10, label: "Alt" }, t0);
S.saveWallet(made.wallet);
const oldExport = I.decodeImportV2Bytes(I.encodeImportV2Bytes(S.loadWallet("max"))); // e.g. a 2nd device's copy
let r = AC.deleteActionCode(S.loadWallet("max"), made.code.id, t0 + 1000);
S.saveWallet(r.wallet);
// normal use: 50 codes created and deleted (or converted) later on
for (let i = 0; i < 50; i++) {
  const c = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "d", amount: 1, label: "T" + i }, t0 + 2000 + i * 1000);
  S.saveWallet(c.wallet);
  const d = AC.deleteActionCode(S.loadWallet("max"), c.code.id, t0 + 2500 + i * 1000);
  S.saveWallet(d.wallet);
}
console.log("deleted list size:", Object.keys(S.loadWallet("max").deletedActionCodes).length, "still lists 'Alt':", made.code.id in S.loadWallet("max").deletedActionCodes);
I.importRemoteWallet(oldExport, {});
const back = S.loadWallet("max").actionCodes.find((c) => c.id === made.code.id);
console.log("after importing the old copy: 'Alt' back:", !!back, "same key:", !!back && back.key === made.code.key);
I.bookActionCode("max", { codeId: made.code.id, key: made.code.key });
console.log("old QR books:", JSON.stringify(plain(S.loadWallet("max").events.map((e) => [e.t, e.n]))));
