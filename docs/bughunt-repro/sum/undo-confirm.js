const R=require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv } = require(R+"harness.js");
const { makeActionsCtx } = require(R+"actions-ctx.js");
const w = makeEnv({ deviceKey: "devA" });
const S = w.dbWalletStorage;
const wallet = S.loadWallet("anna");
const { ctx, state } = makeActionsCtx(w, wallet);
// three bookings, no delete ever
for (let i=0;i<3;i++) w.dbWalletActions.bookDrink(ctx);
console.log("undo #1 ->", w.dbWalletActions.undoLast(ctx), "confirms:", state.confirms.length);
console.log("undo #2 ->", w.dbWalletActions.undoLast(ctx), "confirms:", JSON.stringify(state.confirms));
// pressing "Rückgängig" in the notice (undoBooking) also counts
