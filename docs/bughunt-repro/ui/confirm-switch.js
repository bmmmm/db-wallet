const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, flushHashChanges, statusText } = require(T+"wallet-page");
const { settle } = require(T+"harness");
const $=(w,id)=>w.document.getElementById(id);
(async()=>{
  const w = await bootWalletPage({hash:"max", seed:(e)=>{const S=e.dbWalletStorage;
    for (const [u,n] of [["max",2],["anna",1]]) {const x=S.loadWallet(u); S.appendEvents(x,[S.newEvent(x,"d",n)]);}}});
  const dlg=$(w,"confirm-dialog"); const shown=[];
  dlg.showModal=()=>{dlg.open=true; shown.push($(w,"confirm-text").textContent);};
  dlg.close=()=>{dlg.open=false; dlg.dispatch("close");};
  $(w,"amount").value="25";
  $(w,"btn-drink").click(); await settle();
  console.log("asked:", shown, "open:", dlg.open);
  w.location.hash="#anna"; await flushHashChanges(w);
  console.log("uid", $(w,"uid").textContent, "dialog still open:", dlg.open);
  $(w,"confirm-ok").click(); await settle();
  const S=w.dbWalletStorage;
  console.log("anna:", JSON.stringify(S.loadWallet("anna").events.map(e=>e.t+e.n)), "max:", JSON.stringify(S.loadWallet("max").events.map(e=>e.t+e.n)), "|", statusText(w));
})();
