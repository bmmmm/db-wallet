const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, flushHashChanges, seedOpen } = require(T+"wallet-page");
const { waitFor, settle } = require(T+"harness");
const $=(w,id)=>w.document.getElementById(id);
async function decode(w,url){ const r=await w.dbWalletImportV2.parseImportHashPayload(url.split("#")[1]); const m=r.remote; return {userId:m.userId, events:(m.events||[]).map(e=>e.t+(e.n||""))}; }
(async()=>{
  // A: booking during the export build
  let w = await bootWalletPage({hash:"max", seed:seedOpen(1)});
  $(w,"btn-export").click();
  $(w,"btn-export-link-qr").click();
  await waitFor(()=>$(w,"qr-url").value,"qr1");
  const first=$(w,"qr-url").value;
  $(w,"btn-export-link-qr").click();      // second export: library already loaded
  await new Promise(r=>setImmediate(r));
  $(w,"btn-drink").click();                // book while gzip runs
  console.log("unpaid after booking:", $(w,"unpaid").textContent, "qr-url right after booking:", JSON.stringify($(w,"qr-url").value.slice(-10)));
  await settle(); await new Promise(r=>setTimeout(r,200));
  const shown=$(w,"qr-url").value;
  console.log("QR shown after booking:", JSON.stringify(await decode(w,shown)), "stored unpaid:", $(w,"unpaid").textContent);
  // build a fresh export for comparison
  $(w,"btn-export-link-qr").click(); await new Promise(r=>setTimeout(r,300));
  console.log("fresh export differs from shown:", $(w,"qr-url").value!==shown);

  // B: wallet switch during the export build
  w = await bootWalletPage({hash:"max", seed:(e)=>{const S=e.dbWalletStorage;
    for (const [u,n] of [["max",2],["anna",1]]) {const x=S.loadWallet(u); S.appendEvents(x,[S.newEvent(x,"d",n)]);}}});
  $(w,"btn-export").click(); $(w,"btn-export-link-qr").click();
  await waitFor(()=>$(w,"qr-url").value,"qrA");
  $(w,"btn-export-link-qr").click(); await new Promise(r=>setImmediate(r));
  w.location.hash="#anna"; await flushHashChanges(w);
  console.log("uid now:", $(w,"uid").textContent, "qr-url right after switch:", JSON.stringify($(w,"qr-url").value.slice(-6)));
  await new Promise(r=>setTimeout(r,300));
  const url=$(w,"qr-url").value;
  const tok=url.split("#")[1];
  const res = await w.dbWalletImportV2.decodeImportV2Hash ? null : null;
  console.log("QR shown on anna's page:", !!url, "hint:", $(w,"qr-hint").textContent);
  // decode to find userId
  console.log("decoded QR on anna page:", JSON.stringify(await decode(w,url)));
})();
