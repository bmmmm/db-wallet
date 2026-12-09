// bookDrink(25) asks; while the dialog is open the tab switches to another wallet
// (hash change / back button: switchToUser swaps ctx.getWallet()/getUserId()).
const R=require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, settle } = require(R+"harness.js");
const { makeActionsCtx } = require(R+"actions-ctx.js");
(async () => {
const w = makeEnv({ deviceKey: "devA" });
const S = w.dbWalletStorage;
const anna = S.loadWallet("anna"); S.saveWallet(anna);
const bob = S.loadWallet("bob"); S.saveWallet(bob);
const { ctx, state } = makeActionsCtx(w, anna, { amount: 25 });
let answer; ctx.dialogConfirm = (m) => { state.confirms.push(m); return new Promise((r) => (answer = r)); };
const p = w.dbWalletActions.bookDrink(ctx);
console.log("asked:", state.confirms[0]);
ctx.setWallet(S.loadWallet("bob"));      // switchToUser("bob") while the dialog is open
answer(true); console.log("result:", await p);
console.log("anna unpaid:", w.dbWalletSummary.computeSummarySafe(S.loadWallet("anna")).unpaid,
            "bob unpaid:", w.dbWalletSummary.computeSummarySafe(S.loadWallet("bob")).unpaid);
console.log("notices:", JSON.stringify(state.notices.map(n=>n.text)));
})();
