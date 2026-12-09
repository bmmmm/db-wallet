// "Link einfügen": a fully percent-encoded link (# and : encoded, as encodeURIComponent does) is not recognized.
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv } = require(R + "harness");
const w = makeEnv({ files: ["wallet-helpers.js", "migration.js", "hash-router.js", "wallet-storage.js", "wallet-summary.js", "action-codes.js", "wallet-import-v2.js", "index-ui.js"] });
const link = "https://bmmmm.github.io/db-wallet/wallet.html#i2:H4sIAAAA";
const enc = encodeURIComponent(link);
for (const s of [link, "https://x/wallet.html%23i2:H4sI", enc]) {
  const h = w.dbWalletIndexUI.hashFromPastedLink(s);
  console.log(JSON.stringify(s.slice(0, 60)), "→", JSON.stringify(h), "→", w.dbWalletHashRouter.classifyHash(h).kind);
}
