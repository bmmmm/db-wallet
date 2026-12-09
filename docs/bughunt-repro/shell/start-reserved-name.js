// Start page: typing a reserved name ("theme"/"device"/"registry") twice creates a second wallet
// instead of opening the existing one (violates "An existing name opens that wallet, never makeUniqueUserId").
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const fs = require("fs");
const { makeEnv, makeStorage, settle } = require(R + "harness");
const { makePageDocument } = require(R + "fake-dom");
const INDEX_HTML = fs.readFileSync(R + "../index.html", "utf8");
const SKIP = new Set(["theme.js", "import-preview.js", "sw-register.js"]);
const FILES = Array.from(INDEX_HTML.matchAll(/<script src="(?:\.\/)?([^"]+)"/g)).map((m) => m[1]).filter((f) => !SKIP.has(f));
async function boot(storage) {
  const document = makePageDocument(INDEX_HTML);
  const w = makeEnv({ storage, deviceKey: "devA", document, files: FILES, url: "https://example.invalid/index.html" });
  await Promise.all(document._fire("DOMContentLoaded"));
  await settle();
  return w;
}
(async () => {
  const storage = makeStorage();
  // A wallet "user-theme" already exists (what the first "theme" created).
  const e = makeEnv({ storage, deviceKey: "devA" });
  const S = e.dbWalletStorage;
  const x = S.loadWallet("user-theme");
  S.appendEvents(x, [S.newEvent(x, "d", 3)]);
  const w = await boot(storage);
  const input = w.document.getElementById("username");
  input.value = "theme";
  input.dispatch("input");
  console.log("hint:", w.document.getElementById("username-hint").textContent);
  w.document.getElementById("btn-start").click();
  console.log("navigated to:", JSON.stringify(w._nav.entries.slice(1).map(String)), w._nav.pageLoads);
  input.value = "user-theme";
  input.dispatch("input");
  console.log("hint for 'user-theme':", w.document.getElementById("username-hint").textContent);
})();
