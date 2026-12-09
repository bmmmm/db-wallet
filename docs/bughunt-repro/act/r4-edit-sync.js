// Device A edits (rotates) a local code; B imports A's export. Which QR books on B?
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, plain } = require(R + "harness.js");

function transfer(from, to, userId) {
  const bytes = from.dbWalletImportV2.encodeImportV2Bytes(from.dbWalletStorage.loadWallet(userId));
  const remote = from.dbWalletImportV2.decodeImportV2Bytes(bytes);
  return to.dbWalletImportV2.importRemoteWallet(remote, {});
}

const A = makeEnv({ deviceKey: "devA" });
const B = makeEnv({ deviceKey: "devB" });
for (const e of [A, B]) e.dbWalletHelpers.notify = () => {};
const SA = A.dbWalletStorage;
const SB = B.dbWalletStorage;

let x = SA.loadWallet("max");
const made = A.dbWalletActionCodes.createActionCode(x, { scope: "local", type: "g", amount: 10, label: "Zehner" }, Date.now() - 60000);
SA.saveWallet(made.wallet);
const oldKey = made.code.key;
console.log("import 1 ->", plain(transfer(A, B, "max")));
console.log("B key == A key after first import:", SB.loadWallet("max").actionCodes[0].key === oldKey);

// A revokes the printed QR by an edit: credit 10 -> drink 50 (key rotates)
const ed = A.dbWalletActionCodes.editActionCode(SA.loadWallet("max"), made.code.id, { scope: "local", type: "d", amount: 50, label: "Zehner" });
SA.saveWallet(ed.wallet);
const newKey = ed.code.key;
console.log("A rotated:", newKey !== oldKey);
console.log("import 2 ->", plain(transfer(A, B, "max")));
const bc = SB.loadWallet("max").actionCodes[0];
console.log("B code after import 2:", JSON.stringify({ type: bc.type, amount: bc.amount, keyIsOld: bc.key === oldKey, keyIsNew: bc.key === newKey }));

const notes = [];
B.dbWalletHelpers.notify = (t) => notes.push(String(t));
const before = SB.loadWallet("max").events.length;
B.dbWalletImportV2.bookActionCode("max", { codeId: made.code.id, key: newKey });
console.log("B scans A's NEW QR:", notes.at(-1).replace(/\n/g, " "), "| new events:", SB.loadWallet("max").events.length - before);
B.dbWalletImportV2.bookActionCode("max", { codeId: made.code.id, key: oldKey });
console.log("B scans the OLD (revoked) QR:", notes.at(-1).replace(/\n/g, " "), "| events:", JSON.stringify(plain(SB.loadWallet("max").events.slice(before).map((e) => [e.t, e.n]))));
// and A? old QR refused on A
const na = [];
A.dbWalletHelpers.notify = (t) => na.push(String(t));
A.dbWalletImportV2.bookActionCode("max", { codeId: made.code.id, key: oldKey });
console.log("A scans the OLD QR:", na.at(-1).replace(/\n/g, " "));
// B exports back to A: does A's key survive?
transfer(B, A, "max");
console.log("A key after B->A import still new:", SA.loadWallet("max").actionCodes[0].key === newKey);
