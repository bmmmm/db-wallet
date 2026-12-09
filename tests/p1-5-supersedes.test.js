// P1.5: re-point `supersedes` on migration and import (plan Anhang A5).
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./harness");


const L1 = "legacydev-1700000000000-abc";
const L2 = "legacydev-1700000060000-def";

function legacyEvents() {
  return [
    { id: L1, t: "d", n: 5, ts: 1700000000000 },
    { id: L2, t: "d", n: 2, ts: 1700000060000, supersedes: L1 },
  ];
}

test("A5: migrating a v1 wallet with an edit keeps the total", () => {
  const w = makeEnv();
  const wallet = { userId: "eve", v: 1, events: legacyEvents() };
  assert.equal(w.dbWalletSummary.computeSummary(wallet).total, 2);
  w.dbWalletMigrateV1toV2(wallet);
  assert.equal(w.dbWalletSummary.computeSummary(wallet).total, 2);
  const repl = wallet.events.find((e) => e.oid === L2);
  const orig = wallet.events.find((e) => e.oid === L1);
  assert.equal(repl.supersedes, orig.id);
});

test("import: a legacy edit into an already migrated wallet keeps the total", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const I = w.dbWalletImportV2;
  const walletId = "AAAAAAAAAAAAAAAA";
  // Local: the un-edited legacy entry, migrated on this device.
  const local = { userId: "eve", walletId, v: 1, seq: {}, events: [legacyEvents()[0]], actionCodes: [], devices: [] };
  w.dbWalletMigrateV1toV2(local);
  S.saveWallet(local);
  assert.equal(w.dbWalletSummary.computeSummary(S.loadWallet("eve")).total, 5);
  // Remote: an un-migrated v1 device that edited the entry.
  const built = I.buildImportedWallet({ userId: "eve", walletId, v: 1, events: legacyEvents() });
  assert.equal(built.userId, "eve");
  assert.equal(w.dbWalletSummary.computeSummary(built.wallet).total, 2);
});

// H2.1: the edit order depends on the id alone. The binary codec does not carry
// `oid`, so a migrated v1 edit (its seq is a hash, about 2^52) arrives on
// another device as a plain compact id — it must rank there as it does here.
const { plain } = require("./harness");
const T = Date.UTC(2026, 0, 5, 12, 0, 0);
const unpaid = (w, wallet) => plain(w.dbWalletSummary.computeSummary(plain(wallet))).unpaid;

function v1WithEdit(legacy) {
  const { makeStorage } = require("./harness");
  const storage = makeStorage();
  storage.setItem("db-wallet:vera", JSON.stringify({
    userId: "vera", walletId: "AAAAAAAAAAAAAAAA", v: 1, seq: {},
    events: [
      { id: legacy(0), t: "d", n: 3, ts: T },
      { id: legacy(2), t: "d", n: 5, ts: T + 120000, supersedes: legacy(0) },
    ], actionCodes: [], devices: [],
  }));
  return storage;
}

function editExportImport(legacy) {
  const a = makeEnv({ storage: v1WithEdit(legacy), deviceKey: "devA" });
  const SA = a.dbWalletStorage;
  const wA = SA.loadWallet("vera");
  const root = wA.events.find((e) => e.oid === legacy(0)).id;
  assert.equal(SA.appendEvents(wA, [SA.newEvent(wA, "d", 1, { supersedes: root })]), true);
  const bytes = a.dbWalletImportV2.encodeImportV2Bytes(SA.loadWallet("vera"), "Nord Glow");
  const b = makeEnv({ deviceKey: "devB" });
  const remote = b.dbWalletImportV2.decodeImportV2Bytes(bytes);
  const uid = b.dbWalletImportV2.importRemoteWallet(remote, {});
  return { a, b, root, uid, onA: unpaid(a, SA.loadWallet("vera")), onB: unpaid(b, b.dbWalletStorage.loadWallet(uid)) };
}

test("H2.1: a new edit of a migrated v1 edit wins on both devices after a binary export", () => {
  const r = editExportImport((i) => `legacydev-${T + i * 60000}-r${i}`);
  assert.equal(r.onA, 1, "A shows its own edit");
  assert.equal(r.onB, 1, "B shows the same edit");
  // And a later edit on B takes on B.
  const SB = r.b.dbWalletStorage;
  const wB = SB.loadWallet(r.uid);
  assert.equal(SB.appendEvents(wB, [SB.newEvent(wB, "d", 2, { supersedes: r.root })]), true);
  assert.equal(unpaid(r.b, SB.loadWallet(r.uid)), 2);
});

test("H2.1: the rare migrated edit whose hash seq lies below 2^40 ranks alike on both devices", () => {
  const H = makeEnv().dbWalletHelpers;
  // Find a legacy id whose hash53 lies below 2^40 (about one in 8192).
  let low = null;
  for (let i = 0; !low; i++) {
    const id = `legacydev-${T + 2 * 60000}-q${i}`;
    if (H.hash53(id) < 2 ** 40) low = id;
  }
  const r = editExportImport((i) => (i === 2 ? low : `legacydev-${T + i * 60000}-r${i}`));
  assert.equal(r.onA, r.onB, "both devices pick the same edit");
});

test("H2.1: an imported edit with a seq from 2^40 up does not block a local edit", () => {
  const b = makeEnv({ deviceKey: "devB" });
  const I = b.dbWalletImportV2;
  const S = b.dbWalletStorage;
  const uid = I.importRemoteWallet({ userId: "anna", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2,
    events: [{ id: "devA.1", t: "d", n: 2, ts: T },
      { id: "devA." + (2 ** 41).toString(36), t: "d", n: 9, ts: T, supersedes: "devA.1" }] }, {});
  assert.equal(unpaid(b, S.loadWallet(uid)), 9);
  const w = S.loadWallet(uid);
  assert.equal(S.appendEvents(w, [S.newEvent(w, "d", 1, { supersedes: "devA.1" })]), true);
  assert.equal(unpaid(b, S.loadWallet(uid)), 1, "the local edit wins");
});

test("H2.1: a v1 id carrying this device's key does not lift the counter to the hash seq", () => {
  const storage = v1WithEdit((i) => `devA-${T + i * 60000}-r${i}`);
  const a = makeEnv({ storage, deviceKey: "devA" });
  const S = a.dbWalletStorage;
  const w = S.loadWallet("vera");
  const ev = S.newEvent(w, "d", 1);
  const seq = a.dbWalletHelpers.parseCompactEventId(ev.id).seq;
  assert.ok(seq < 100, `the next own id stays small, got ${seq}`);
});

test("H2.1: a migrated delete with this device's key is not the newest own event", () => {
  const { makeStorage } = require("./harness");
  const legacy = (i) => `devA-${T + i * 60000}-r${i}`;
  const storage = makeStorage();
  storage.setItem("db-wallet:vera", JSON.stringify({
    userId: "vera", walletId: "AAAAAAAAAAAAAAAA", v: 1, seq: {},
    events: [
      { id: legacy(0), t: "d", n: 3, ts: T },
      { id: legacy(1), t: "d", n: 1, ts: T + 60000 },
      { id: legacy(2), t: "x", ref: legacy(1), ts: T + 120000 },
    ], actionCodes: [], devices: [],
  }));
  const a = makeEnv({ storage, deviceKey: "devA" });
  const S = a.dbWalletStorage;
  const w = S.loadWallet("vera");
  assert.equal(S.appendEvents(w, [S.newEvent(w, "d", 1)]), true);
  const plan = S.resolveUndoTarget(S.loadWallet("vera"));
  assert.equal(plan.afterDeletion, false, "the last own action was a booking");
});
