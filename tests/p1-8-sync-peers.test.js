// P1.8: syncPeers hardened against "__proto__" peer keys.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./harness");


const PROPS = ["label", "updatedAt", "peerEventCount", "commonEventCount"];

function importFrom(w, deviceId) {
  const I = w.dbWalletImportV2;
  const S = w.dbWalletStorage;
  const built = I.buildImportedWallet({
    userId: "pia",
    walletId: "AAAAAAAAAAAAAAAA",
    v: 2,
    deviceId,
    events: [{ id: "devR.1", t: "d", n: 1, ts: 1700000000000 }],
  });
  S.saveWallet(built.wallet);
  return built;
}

for (const evil of ["__proto__", "constructor", "prototype"]) {
  test(`import with device id ${evil} after a normal import pollutes nothing`, () => {
    const w = makeEnv({ deviceKey: "devA" });
    importFrom(w, "devR"); // first import: syncPeers now persisted as plain JSON
    const built = importFrom(w, evil);
    const fresh = w._eval("({})");
    for (const p of PROPS) {
      assert.equal(p in fresh, false, `Object.prototype.${p} polluted`);
    }
    const peers = built.wallet.syncPeers;
    assert.equal(Object.getPrototypeOf(peers), null, "syncPeers is null-prototype");
    assert.equal(Object.prototype.hasOwnProperty.call(peers, evil), false);
    if (evil === "constructor") {
      assert.equal(typeof w._eval("({})").constructor, "function");
    }
  });
}

test("loadWallet returns syncPeers as a null-prototype map", () => {
  const w = makeEnv({ deviceKey: "devA" });
  importFrom(w, "devR");
  const peers = w.dbWalletStorage.loadWallet("pia").syncPeers;
  assert.equal(Object.getPrototypeOf(peers), null);
  assert.ok(Object.prototype.hasOwnProperty.call(peers, "devR"));
});

test("an import records only what the sync line reads", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const peer = importFrom(w, "devR").wallet.syncPeers.devR;
  assert.deepEqual(Object.keys(peer).sort(), ["commonEventCount", "label", "updatedAt"]);
  assert.equal(peer.commonEventCount, 1);
});

// H5.3: opening the own export on the same device adds no sync partner (the
// sync line would show and turn red after 10 days); an old state that stored
// one is ignored by pickActivePeer.
test("the own export is no sync partner", () => {
  const a = makeEnv({ deviceKey: "devA" });
  const S = a.dbWalletStorage;
  const I = a.dbWalletImportV2;
  const wl = S.loadWallet("anna");
  assert.equal(S.appendEvents(wl, [S.newEvent(wl, "d", 1)]), true);
  const remote = I.decodeImportV2Bytes(I.encodeImportV2Bytes(S.loadWallet("anna"), ""));
  assert.equal(remote.deviceId, "devA");
  const built = I.buildImportedWallet(remote);
  assert.equal(S.saveWallet(built.wallet), true);
  const after = S.loadWallet("anna");
  assert.equal(Object.keys(after.syncPeers || {}).length, 0);
  assert.equal(a.dbWalletSync.pickActivePeer(after), null);

  after.syncPeers = { devA: { label: "Remote", updatedAt: Date.now(), commonEventCount: 1 } };
  assert.equal(a.dbWalletSync.pickActivePeer(after), null, "an old self entry is ignored");
  after.syncPeers.devB = { label: "Remote", updatedAt: Date.now() - 1000, commonEventCount: 1 };
  assert.equal(a.dbWalletSync.pickActivePeer(after).peerKey, "devB");
});
