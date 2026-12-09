// H6.2 (from "Offen geblieben"): a hash change while an import still
// decompresses was dropped (handlingHash): a wallet link or a scanned acg:
// code in that moment did nothing, without a word. The newest one now runs
// after the import.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv, makeStorage, settle } = require("./harness");
const { bootWalletPage, seedOpen, flushHashChanges } = require("./wallet-page");

async function importToken() {
  const a = makeEnv({ deviceKey: "devX" });
  const S = a.dbWalletStorage;
  const t = S.loadWallet("tom");
  S.appendEvents(t, [S.newEvent(t, "d", 2)]);
  const bytes = a.dbWalletImportV2.encodeImportV2Bytes(S.loadWallet("tom"), "");
  const gz = await new Response(
    new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  return a.dbWalletHelpers.base64UrlEncodeBytes(new Uint8Array(gz));
}

function gateGunzip(w) {
  let open;
  const gate = new Promise((r) => (open = r));
  const Real = w.DecompressionStream;
  w.DecompressionStream = class {
    constructor(f) {
      const r = new Real(f);
      this.writable = r.writable;
      this.readable = r.readable.pipeThrough(new TransformStream({ start: () => gate }));
    }
  };
  return open;
}

test("a wallet link during an import opens after it", async () => {
  const tok = await importToken();
  const storage = makeStorage();
  const w = await bootWalletPage({
    hash: "max",
    storage,
    seed: (e) => {
      seedOpen(1)(e);
      const S = e.dbWalletStorage;
      const x = S.loadWallet("anna");
      S.appendEvents(x, [S.newEvent(x, "d", 5)]);
    },
  });
  const open = gateGunzip(w);
  w.location.hash = "i2:" + tok;
  const first = w._nav.flush();
  await settle();
  w.location.hash = "anna";
  await Promise.all(w._nav.flush());
  open();
  await Promise.all(first);
  await flushHashChanges(w);
  await settle();
  assert.ok(w.dbWalletStorage.loadWallet("tom").events.length > 0, "the import ran");
  assert.equal(w.document.getElementById("uid").textContent, "anna");
  assert.equal(w.location.hash, "#anna");
});
