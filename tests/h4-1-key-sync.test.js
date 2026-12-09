// H4.1 (E8): an edit rotates a code's key — that is how a printed QR gets
// revoked. The import took label/amount/type of a newer code but never its
// key, so on a second device the revoked QR kept booking (now the new
// values) and the new QR was refused. A newer remote code now brings its key.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv, plain } = require("./harness");

function transfer(from, to, userId) {
  const I = from.dbWalletImportV2;
  const remote = I.decodeImportV2Bytes(I.encodeImportV2Bytes(from.dbWalletStorage.loadWallet(userId)));
  return to.dbWalletImportV2.importRemoteWallet(remote, {});
}

function setup() {
  const A = makeEnv({ deviceKey: "devA" });
  const B = makeEnv({ deviceKey: "devB" });
  const notes = { A: [], B: [] };
  A.dbWalletHelpers.notify = (t) => notes.A.push(String(t));
  B.dbWalletHelpers.notify = (t) => notes.B.push(String(t));
  const SA = A.dbWalletStorage;
  const made = A.dbWalletActionCodes.createActionCode(
    SA.loadWallet("max"),
    { scope: "local", type: "g", amount: 10, label: "Zehner" },
    Date.now() - 60000,
  );
  assert.equal(SA.saveWallet(made.wallet), true);
  assert.equal(transfer(A, B, "max"), "max");
  return { A, B, notes, code: made.code };
}

test("a revoke by edit reaches the second device with the import", () => {
  const { A, B, code } = setup();
  const SA = A.dbWalletStorage;
  const SB = B.dbWalletStorage;
  const ed = A.dbWalletActionCodes.editActionCode(SA.loadWallet("max"), code.id, {
    scope: "local",
    type: "d",
    amount: 50,
    label: "Zehner",
  });
  assert.equal(SA.saveWallet(ed.wallet), true);
  assert.notEqual(ed.code.key, code.key, "the edit rotated the key");
  transfer(A, B, "max");
  const bc = SB.loadWallet("max").actionCodes[0];
  assert.deepEqual(plain({ type: bc.type, amount: bc.amount, key: bc.key }), { type: "d", amount: 50, key: ed.code.key });

  const before = SB.loadWallet("max").events.length;
  B.dbWalletImportV2.bookActionCode("max", { codeId: code.id, key: code.key });
  assert.equal(SB.loadWallet("max").events.length, before, "the old QR books nothing on B");
  B.dbWalletImportV2.bookActionCode("max", { codeId: code.id, key: ed.code.key });
  const added = SB.loadWallet("max").events.slice(before);
  assert.deepEqual(plain(added.map((e) => [e.t, e.n])), [["d", 50]], "the new QR books");
});

test("an older or equally old remote copy keeps the local key", () => {
  const { A, B, code } = setup();
  const SB = B.dbWalletStorage;
  // B rotates its key (a newer edit); A's older copy comes in again.
  const ed = B.dbWalletActionCodes.editActionCode(SB.loadWallet("max"), code.id, {
    scope: "local",
    type: "g",
    amount: 10,
    label: "Zehner",
  });
  assert.equal(SB.saveWallet(ed.wallet), true);
  transfer(A, B, "max");
  assert.equal(SB.loadWallet("max").actionCodes[0].key, ed.code.key);
});
