const { makeEnv, plain, persisted } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
for (const ts of [-5, 1e300, 8.64e15 + 1, 4e18]) {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage, I = w.dbWalletImportV2;
  let wal = S.loadWallet("dora");
  S.appendEvents(wal, [S.newEvent(wal, "d", 1)]);
  I.importRemoteWallet({ userId: "dora", walletId: wal.walletId, v: 2, events: [{ id: "devX.1", t: "d", n: 1, ts }] }, {});
  wal = S.loadWallet("dora");
  const stored = wal.events.find(e => e.id === "devX.1");
  let res;
  try { const b = I.encodeImportV2Bytes(wal, null); res = "export ok (" + b.length + " bytes)"; } catch (e) { res = "export THROWS: " + e.message; }
  let sum; try { const s = w.dbWalletSummary.computeSummarySafe(wal); sum = `total=${s.total}`; } catch (e) { sum = "summary throws " + e.message; }
  console.log(`ts=${ts}: stored ts=${stored && stored.ts} -> ${res}; ${sum}`);
}
