const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, seedOpen, statusText } = require(T+"wallet-page");
const { makeStorage, persisted, settle } = require(T+"harness");
const $=(w,id)=>w.document.getElementById(id);
(async()=>{
  const storage=makeStorage();
  const w = await bootWalletPage({hash:"max", storage, seed:seedOpen(3)});
  console.log("before: unpaid", $(w,"unpaid").textContent);
  storage.removeItem("db-wallet:max");           // start page "Löschen" in another tab
  w._dispatch("storage",{key:"db-wallet:max", newValue:null});
  await settle();
  console.log("after delete elsewhere: uid", $(w,"uid").textContent, "unpaid", $(w,"unpaid").textContent, "status:", JSON.stringify(statusText(w)), "notice:", !!w.document.getElementById("global-action-message"));
  $(w,"btn-drink").click(); await settle();
  const p=persisted(storage,"max");
  console.log("stored after a booking in the old tab:", p && JSON.stringify(p.events.map(e=>e.t+e.n)));
})();
