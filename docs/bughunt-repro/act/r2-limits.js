// Booking limits (E5: drinks <= 99, confirm from 20; credit <= 999) on the code paths.
const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, plain } = require(R + "harness.js");
const { bootWalletPage, flushHashChanges, statusText } = require(R + "wallet-page.js");

(async () => {
  const w = makeEnv({ deviceKey: "devA" });
  const { dbWalletStorage: S, dbWalletActionCodes: AC, dbWalletImportV2: I, dbWalletActions: A } = w;
  console.log("LIMITS", JSON.stringify(plain(A.LIMITS)));
  let x = S.loadWallet("max");
  S.saveWallet(x);
  // the panel's create path, amount typed as "500" (local, drink)
  const made = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "d", amount: "500", label: "" });
  console.log("created local drink code amount=", made.code.amount);
  S.saveWallet(made.wallet);
  let confirms = 0;
  w.confirm = () => { confirms++; return true; };
  I.bookActionCode("max", { codeId: made.code.id, key: made.code.key });
  console.log("ac: booking events=", JSON.stringify(plain(S.loadWallet("max").events.map((e) => [e.t, e.n]))), "confirms=", confirms);
  const big = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "g", amount: "1e9", label: "" });
  console.log("credit code amount from '1e9' =", big.code.amount);
  const big2 = AC.createActionCode(S.loadWallet("max"), { scope: "local", type: "g", amount: 5000, label: "" });
  S.saveWallet(big2.wallet);
  I.bookActionCode("max", { codeId: big2.code.id, key: big2.code.key });
  console.log("credit booking:", JSON.stringify(plain(S.loadWallet("max").events.map((e) => [e.t, e.n]))));

  // acg: 100 drinks on an open page
  const p = await bootWalletPage({ hash: "anna", seed: (e) => e.dbWalletStorage.saveWallet(e.dbWalletStorage.loadWallet("anna")) });
  const msgs = [];
  p.confirm = (m) => { msgs.push(String(m)); return true; };
  p.location.hash = p.dbWalletActionCodes.encodeGlobalActionHash({ v: 1, t: "d", n: 100 });
  await flushHashChanges(p);
  console.log("acg: d100 ->", JSON.stringify(plain(p.dbWalletStorage.loadWallet("anna").events.map((e) => [e.t, e.n]))), "confirm text:", msgs);
  // compare: the normal drink path with 100
  console.log("status:", statusText(p));
})();
