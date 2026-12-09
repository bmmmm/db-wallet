// H4.3 (E11): the deletion list of action codes keeps every entry locally (up
// to 1000, a guard against crafted imports) and in the JSON backup; only the
// QR codec's "dc" block carries the newest 50. Before, the list itself was cut
// to 50, so after 50 more deletions an old copy brought a deleted code back,
// key and all, and its printed QR booked again.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv, plain } = require("./harness");

const DAY = 86400e3;

// "Alt" is created and deleted first, then `more` codes are created and
// deleted after it. Returns the old copy (QR bytes and JSON backup) taken
// while "Alt" still existed.
function deleteMany(more) {
  const A = makeEnv({ deviceKey: "devA" });
  A.dbWalletHelpers.notify = () => {};
  const S = A.dbWalletStorage;
  const AC = A.dbWalletActionCodes;
  const I = A.dbWalletImportV2;
  const t0 = Date.now() - 10 * DAY;
  const made = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "g", amount: 10, label: "Alt" }, t0);
  S.saveWallet(made.wallet);
  const oldBytes = I.encodeImportV2Bytes(S.loadWallet("max"), null);
  const oldJson = JSON.parse(JSON.stringify(S.walletBackupData(S.loadWallet("max"), null)));
  S.saveWallet(AC.deleteActionCode(S.loadWallet("max"), made.code.id, t0 + 1000).wallet);
  for (let i = 0; i < more; i++) {
    const c = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "d", amount: 1, label: "T" + i }, t0 + 2000 + i * 1000);
    S.saveWallet(c.wallet);
    S.saveWallet(AC.deleteActionCode(S.loadWallet("max"), c.code.id, t0 + 2500 + i * 1000).wallet);
  }
  return { A, S, I, id: made.code.id, oldBytes, oldJson };
}

function importBuilt(env, payload) {
  const built = env.dbWalletImportV2.buildImportedWallet(payload);
  assert.equal(env.dbWalletStorage.saveWallet(built.wallet, { quiet: true }), true);
  return env.dbWalletStorage.loadWallet("max");
}

const has = (wallet, id) => wallet.actionCodes.some((c) => c.id === id);

test("after 51 deletions the old copy (QR link) does not bring the first code back", () => {
  const { A, S, I, id, oldBytes } = deleteMany(50);
  assert.equal(Object.keys(S.loadWallet("max").deletedActionCodes).length, 51);
  const after = importBuilt(A, I.decodeImportV2Bytes(oldBytes));
  assert.equal(has(after, id), false);
  assert.ok(id in after.deletedActionCodes);
});

test("after 51 deletions the old copy (JSON backup) does not bring the first code back", () => {
  const { A, id, oldJson } = deleteMany(50);
  const after = importBuilt(A, oldJson);
  assert.equal(has(after, id), false);
});

test("the JSON backup carries the whole list; another device learns all 51", () => {
  const { S, id, oldBytes } = deleteMany(50);
  const json = JSON.parse(JSON.stringify(S.walletBackupData(S.loadWallet("max"), null)));
  assert.equal(Object.keys(json.deletedActionCodes).length, 51);
  const B = makeEnv({ deviceKey: "devB" });
  importBuilt(B, B.dbWalletImportV2.decodeImportV2Bytes(oldBytes));
  const onB = importBuilt(B, json);
  assert.equal(has(onB, id), false);
});

test("a dc block never holds more than the newest 50", () => {
  const { S, I, id } = deleteMany(59);
  const local = S.loadWallet("max").deletedActionCodes;
  assert.equal(Object.keys(local).length, 60);
  const decoded = I.decodeImportV2Bytes(I.encodeImportV2Bytes(S.loadWallet("max"), null));
  const sent = Object.keys(decoded.deletedActionCodes);
  assert.equal(sent.length, 50);
  const newest = Object.keys(local)
    .sort((a, b) => local[b] - local[a] || (a < b ? -1 : 1))
    .slice(0, 50);
  assert.deepEqual(sent, newest, "newest first, as before");
  assert.ok(!sent.includes(id), "the oldest stays home");
});

test("the local list keeps at most 1000, the newest", () => {
  const AC = makeEnv().dbWalletActionCodes;
  const many = {};
  for (let i = 0; i < 1005; i++) many["c" + i] = 1000 + i;
  const out = plain(AC.normalizeDeletedActionCodes(many));
  assert.equal(Object.keys(out).length, 1000);
  assert.ok(!("c0" in out) && !("c4" in out) && "c5" in out && "c1004" in out);
  const merged = plain(AC.mergeDeletedActionCodes(many, { x: 5000 }));
  assert.equal(Object.keys(merged).length, 1000);
});
