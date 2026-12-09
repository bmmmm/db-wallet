// Panel: an edit (scope change local -> global) or a create whose save fails (storage full).
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage } = require(R + "wallet-page.js");
const { makeStorage, plain } = require(R + "harness.js");
const { find, findAll, button, card } = require(R + "fake-dom.js");

function seedCode(e) {
  const S = e.dbWalletStorage;
  const AC = e.dbWalletActionCodes;
  const x = S.loadWallet("max");
  x.actionCodes = [AC.buildActionCode({ type: "d", amount: 1, label: "Runde" }, 1000)];
  S.saveWallet(x);
}
const status = (w) => w.document.getElementById("status-text").textContent;

(async () => {
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedCode });
  const body = w.document.getElementById("action-codes-body");
  button(card(body, "Runde"), "Bearbeiten").click();
  // switch to global
  button(body, "🌍 Global").click();
  storage.quota = 10; // storage full from now on
  button(body, "Speichern").click();
  console.log("EDIT local->global, save failed: status =", JSON.stringify(status(w)));
  console.log("  stored codes:", JSON.stringify(plain(w.dbWalletStorage.loadWallet("max").actionCodes.map((c) => c.label))),
    "globals:", JSON.stringify(plain((w.dbWalletStorage.loadWallet("max").globalActionCodes || []).map((c) => c.label))));

  // same-scope edit with a failed save: any message?
  const w2 = await bootWalletPage({ hash: "max", storage: (() => { const s = makeStorage(); return s; })(), seed: seedCode });
  const body2 = w2.document.getElementById("action-codes-body");
  button(card(body2, "Runde"), "Bearbeiten").click();
  const amount = findAll(body2, (c) => c.tagName === "INPUT" && c.type === "number")[0];
  amount.value = "4";
  w2.localStorage.quota = 10;
  const before = status(w2);
  button(body2, "Speichern").click();
  console.log("EDIT same scope, save failed: status =", JSON.stringify(status(w2)), "(before:", JSON.stringify(before) + ")");
  console.log("  edit form still open?", !!findAll(body2, (c) => c.classList && c.classList.contains("action-code-form")).length);
})();
