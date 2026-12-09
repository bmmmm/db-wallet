// A cut-off codec-2 i2u link that loses the "se" block imports without error;
// the edit counts as a second drink, and a later import of the FULL link does
// not repair it (dedup by id keeps the local copy without supersedes).
const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const T = Date.UTC(2026, 10, 1, 18, 0, 0);
(async () => {
  const A = makeEnv({ deviceKey: "devA" });
  const wallet = {
    userId: "anna", walletId: "AAECAwQFBgcICQoLDA0ODw", v: 2, seq: { devA: 3 },
    events: [
      { id: "devA.1", t: "d", n: 2, ts: T },
      { id: "devA.2", t: "d", n: 1, ts: T + 60000 },
      { id: "devA.3", t: "d", n: 4, ts: T + 120000, supersedes: "devA.1" },
    ], actionCodes: [], devices: [],
  };
  const bytes = A.dbWalletImportV2.encodeImportV2Bytes(wallet, "Nord Glow");
  const sum = (w, ev) => { const s = w.dbWalletSummary.computeSummary({ events: plain(ev) }); return `unpaid=${s.unpaid} total=${s.total}`; };
  console.log("A:", sum(A, wallet.events), "codec", bytes[3]);
  // find the "se" block start: cut the byte payload right before it
  let se = -1; for (let i = bytes.length - 8; i > 4; i--) if (bytes[i] === 115 && bytes[i + 1] === 101 && bytes[i + 2] === 1) { se = i; break; }
  const H = A.dbWalletHelpers;
  const fullTok = H.base64UrlEncodeBytes(bytes), cutTok = H.base64UrlEncodeBytes(bytes.slice(0, se));
  console.log("link length full/cut:", fullTok.length, cutTok.length, "(cut = first", cutTok.length, "chars of the full link:", fullTok.startsWith(cutTok.slice(0, -1)), ")");
  const B = makeEnv({ deviceKey: "devB" });
  const IB = B.dbWalletImportV2;
  const r1 = await IB.parseImportHashPayload("i2u:" + cutTok);
  const uid = IB.importRemoteWallet(r1.remote, {});
  console.log("B after cut link: uid", uid, sum(B, B.dbWalletStorage.loadWallet(uid).events), "alerts", plain(B._alerts));
  const r2 = await IB.parseImportHashPayload("i2u:" + fullTok);
  IB.importRemoteWallet(r2.remote, {});
  console.log("B after FULL link:", sum(B, B.dbWalletStorage.loadWallet(uid).events));
})();
