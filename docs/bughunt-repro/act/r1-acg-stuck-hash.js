// acg: applied twice within 750 ms, and acg: with a failed save: the hash stays.
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, flushHashChanges, statusText } = require(R + "wallet-page.js");

function seed(e) {
  const S = e.dbWalletStorage;
  S.saveWallet(S.loadWallet("anna"));
}

(async () => {
  // --- A: quick double tap on the same acg: link
  const w = await bootWalletPage({ hash: "anna", seed });
  const AC = w.dbWalletActionCodes;
  const acg = AC.encodeGlobalActionHash({ v: 1, t: "g", n: 5, l: "Fünf" });
  w.location.hash = acg;
  await flushHashChanges(w);
  console.log("A1 after first apply: hash=", w.location.hash.slice(1), "events=", w.dbWalletStorage.loadWallet("anna").events.length);
  w.location.hash = acg; // second tap within 750 ms
  await flushHashChanges(w);
  console.log("A2 after dup tap: hash starts acg:", w.location.hash.slice(1).startsWith("acg:"), "events=", w.dbWalletStorage.loadWallet("anna").events.length);
  // much later: tap the same link again -> same fragment, no hashchange at all
  await new Promise((r) => setTimeout(r, 800));
  w.location.hash = acg;
  const queued = w._nav.flush ? null : null;
  await flushHashChanges(w);
  console.log("A3 third tap (>750 ms later): events=", w.dbWalletStorage.loadWallet("anna").events.length, "hash acg?", w.location.hash.slice(1).startsWith("acg:"));

  // --- B: acg: when the save fails
  const w2 = await bootWalletPage({ hash: "anna", seed });
  w2.localStorage.quota = 10; // everything fails now
  if (w2._storage) w2._storage.quota = 10;
  const acg2 = w2.dbWalletActionCodes.encodeGlobalActionHash({ v: 1, t: "d", n: 2 });
  w2.location.hash = acg2;
  await flushHashChanges(w2);
  console.log("B save-failed: status=", JSON.stringify(statusText(w2)), "hash acg?", w2.location.hash.slice(1).startsWith("acg:"));
})();
