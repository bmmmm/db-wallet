// editEntry's pay-crossing probe uses the OLD amount at the new date. With a pay
// that settled nothing (its drinks deleted later / a second device's pay),
// a combined date+amount edit moves drinks across that pay and they vanish as "paid".
const R=require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv } = require(R+"harness.js");
const { makeActionsCtx } = require(R+"actions-ctx.js");
const w = makeEnv({ deviceKey: "devA" });
const S = w.dbWalletStorage, A = w.dbWalletActions, Sum = w.dbWalletSummary;
const DAY = 86400000; const day0 = new Date(); day0.setHours(0,0,0,0); const mon = day0.getTime() - 4*DAY;
const fmt = (ts) => w.dbWalletHelpers.formatDate(ts);
const add = (t, n, ts) => { const wl = S.loadWallet("anna"); const e = S.newEvent(wl, t, n); e.ts = ts; S.appendEvents(wl, [e]); return e; };
const show = (label) => { const s = Sum.computeSummarySafe(S.loadWallet("anna")); console.log(label.padEnd(34), "unpaid", s.unpaid, "credit", s.credit, "total", s.total); };
const d2 = add("d", 2, mon + 9*3600e3);          // Mon 09:00  2 drinks
add("p", undefined, mon + DAY + 9*3600e3);        // Tue 09:00  pay (settles the 2)
let { ctx, state } = makeActionsCtx(w, S.loadWallet("anna"));
A.deleteEntry(ctx, d2.id);                         // the 2 were a mistake -> the pay now settles nothing
const g = add("g", 3, mon + 2*DAY + 8*3600e3);    // Wed 08:00  credit 3
({ ctx, state } = makeActionsCtx(w, S.loadWallet("anna")));
console.log("move credit to Mon:", A.editEntry(ctx, g.id, { date: fmt(mon), amount: "3" }), state.alerts); // crosses the pay, allowed (neutral)
const d1 = add("d", 1, mon + 3*DAY + 10*3600e3);  // Thu 10:00  1 drink
show("before edit:");
// what the user asks for, step by step: amount 5 at the same day, then move to Monday
const probeW = makeEnv({ deviceKey: "devA", storage: undefined });
({ ctx, state } = makeActionsCtx(w, S.loadWallet("anna")));
const ok = A.editEntry(ctx, d1.id, { date: fmt(mon), amount: "5" });
console.log("edit Thu 1 -> Mon 5:", ok, "alerts:", JSON.stringify(state.alerts));
show("after combined date+amount edit:");
// control: the same two changes as separate edits
const w2 = makeEnv({ deviceKey: "devA" });
{ // control on a fresh copy: amount first, then the date -> the move is refused
  const S2 = w2.dbWalletStorage;
  const add2 = (t, n, ts) => { const wl = S2.loadWallet("anna"); const e = S2.newEvent(wl, t, n); e.ts = ts; S2.appendEvents(wl, [e]); return e; };
  const x = add2("d", 2, mon + 9*3600e3); add2("p", undefined, mon + DAY + 9*3600e3);
  let c = makeActionsCtx(w2, S2.loadWallet("anna")); w2.dbWalletActions.deleteEntry(c.ctx, x.id);
  const g2 = add2("g", 3, mon + 2*DAY + 8*3600e3);
  c = makeActionsCtx(w2, S2.loadWallet("anna")); w2.dbWalletActions.editEntry(c.ctx, g2.id, { date: fmt(mon), amount: "3" });
  const y = add2("d", 1, mon + 3*DAY + 10*3600e3);
  c = makeActionsCtx(w2, S2.loadWallet("anna")); w2.dbWalletActions.editEntry(c.ctx, y.id, { date: fmt(mon + 3*DAY), amount: "5" });
  console.log("control step1 amount 5 (Thu): unpaid", w2.dbWalletSummary.computeSummarySafe(S2.loadWallet("anna")).unpaid);
  c = makeActionsCtx(w2, S2.loadWallet("anna"));
  console.log("control step2 move to Mon:", w2.dbWalletActions.editEntry(c.ctx, y.id, { date: fmt(mon), amount: "5" }), JSON.stringify(c.state.alerts));
}
