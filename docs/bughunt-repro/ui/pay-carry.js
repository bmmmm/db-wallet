const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, flushHashChanges, statusText } = require(T+"wallet-page");
const { settle } = require(T+"harness");
const $=(w,id)=>w.document.getElementById(id);
(async()=>{
  const w = await bootWalletPage({hash:"max", seed:(e)=>{const S=e.dbWalletStorage;
    for (const [u,n] of [["max",2],["anna",1]]) {const x=S.loadWallet(u); S.appendEvents(x,[S.newEvent(x,"d",n)]);}}});
  $(w,"amount").value="5";
  $(w,"btn-pay").click(); $(w,"btn-credit").click(); $(w,"credit-amount").value="50";
  w.location.hash="#anna"; await flushHashChanges(w);
  console.log("uid", $(w,"uid").textContent, "| pay-options", $(w,"pay-options").style.display, "| credit-form", $(w,"credit-form").style.display, "| credit-amount", $(w,"credit-amount").value, "| amount", $(w,"amount").value, "| btn-drink", $(w,"btn-drink").style.display);
  $(w,"credit-form").dispatch("submit"); await settle();
  const an=w.dbWalletStorage.loadWallet("anna");
  console.log("anna events:", JSON.stringify(an.events.map(e=>e.t+e.n)), "|", statusText(w));
})();
