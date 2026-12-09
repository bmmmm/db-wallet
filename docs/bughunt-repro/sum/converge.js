const R=require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, plain } = require(R+"harness.js");
const { makeActionsCtx } = require(R+"actions-ctx.js");
let seed = +(process.argv[2]||1);
const rnd = () => { seed = (seed*1103515245+12345) & 0x7fffffff; return seed/0x7fffffff; };
const pick = (a) => a[Math.floor(rnd()*a.length)];
function sync(from, to, u) {
  const bytes = from.dbWalletImportV2.encodeImportV2Bytes(from.dbWalletStorage.loadWallet(u), "");
  const remote = to.dbWalletImportV2.decodeImportV2Bytes(bytes);
  const built = to.dbWalletImportV2.buildImportedWallet(remote);
  to.dbWalletStorage.ensureDeviceSeq(built.wallet);
  if (!to.dbWalletStorage.saveWallet(built.wallet)) throw new Error("save");
}
const DAY=86400000, now=Date.now();
const fmt=(ts)=>{const d=new Date(ts);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
let bad=0;
const RUNS=+(process.argv[3]||40);
for (let run=0; run<RUNS; run++) {
  const devs = ["devA","devB","devC"].map(k=>makeEnv({deviceKey:k}));
  { const S0=devs[0].dbWalletStorage; const w0=S0.loadWallet("u"); const e0=S0.newEvent(w0,"d",1); e0.ts=now-6*DAY; S0.appendEvents(w0,[e0]); }
  // shared start
  sync(devs[0],devs[1],"u"); sync(devs[0],devs[2],"u");
  for (let i=0;i<40;i++) {
    const d = pick(devs); const S=d.dbWalletStorage; const A=d.dbWalletActions;
    const wallet=S.loadWallet("u"); const {ctx}=makeActionsCtx(d,wallet,{amount:1+Math.floor(rnd()*3)});
    const r=rnd();
    if (r<0.35) { const t=pick(["d","d","d","g","p"]); const ev=S.newEvent(wallet,t,t==="p"?undefined:1+Math.floor(rnd()*3)); ev.ts=now-Math.floor(rnd()*5*DAY); S.appendEvents(wallet,[ev]); }
    else if (r<0.5) { const eff=d.dbWalletSummary.computeSummarySafe(wallet).eventsEffectiveSorted; if(eff.length){const e=pick(eff); A.editEntry(ctx,d.dbWalletHelpers.eventRootId(e),{date:fmt(now-Math.floor(rnd()*5*DAY)),amount:String(1+Math.floor(rnd()*4))});} }
    else if (r<0.6) { const eff=d.dbWalletSummary.computeSummarySafe(wallet).eventsEffectiveSorted; if(eff.length){const e=pick(eff); A.deleteEntry(ctx,d.dbWalletHelpers.eventRootId(e));} }
    else if (r<0.7) { A.undoLast(ctx); }
    else { const a=pick(devs), b=pick(devs); if(a!==b) sync(a,b,"u"); }
  }
  // full mesh sync twice
  for (let k=0;k<2;k++) for (const a of devs) for (const b of devs) if(a!==b) sync(a,b,"u");
  const res = devs.map(d=>{const wl=d.dbWalletStorage.loadWallet("u"); const s=plain(d.dbWalletSummary.computeSummarySafe(wl)); return JSON.stringify([s.total,s.unpaid,s.credit,s.eventsSorted.map(e=>e.id)]);});
  const evs = devs.map(d=>JSON.stringify(d.dbWalletStorage.loadWallet("u").events.map(e=>e.id).sort()));
  if (new Set(res).size!==1) { bad++; console.log("run",run,"DIVERGE", evs[0]===evs[1]&&evs[1]===evs[2]?"(same ids)":"(different ids)"); res.forEach(x=>console.log("  ",x.slice(0,200))); }
  // shuffle invariance on devA
  const d=devs[0]; const wl=d.dbWalletStorage.loadWallet("u");
  const base=JSON.stringify(plain(d.dbWalletSummary.computeSummarySafe(wl)));
  for (let s=0;s<20;s++){ const ev=wl.events.slice(); for(let i=ev.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[ev[i],ev[j]]=[ev[j],ev[i]];} const x=JSON.stringify(plain(d.dbWalletSummary.computeSummarySafe({userId:wl.userId,v:wl.v,events:ev}))); if(x!==base){bad++;console.log("run",run,"SHUFFLE differs");break;} }
}
console.log("runs",RUNS,"bad",bad);
