const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, seedOpen } = require(T+"wallet-page");
const { find, findAll } = require(T+"fake-dom");
const { settle } = require(T+"harness");
const $=(w,id)=>w.document.getElementById(id);
(async()=>{
  const w = await bootWalletPage({hash:"max", seed:seedOpen(1)});
  $(w,"mode-raw").click();
  const sel=$(w,"device-symbol-selector");
  find(sel,(el)=>el.tagName==="BUTTON"&&el.classList.contains("device-toggle")).click();
  const sym=findAll(sel,(el)=>el.tagName==="BUTTON"&&el.classList.contains("device-symbol"))[2];
  const chosen=sym.textContent; sym.click(); await settle();
  $(w,"mode-diagram").click(); $(w,"mode-raw").click();
  const raw=JSON.parse($(w,"history").textContent);
  const stored=w.dbWalletStorage.loadWallet("max");
  console.log("chosen", chosen, "| raw devices:", JSON.stringify(raw.devices.map(d=>d.symbol||null)), "| stored devices:", JSON.stringify(stored.devices.map(d=>d.symbol||null)));
})();
