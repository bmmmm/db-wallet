const T=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, flushHashChanges, statusText } = require(T+"wallet-page");
const { persisted, settle } = require(T+"harness");
const { findAll, find } = require(T+"fake-dom");
const $=(w,id)=>w.document.getElementById(id);
const rows=(w)=>findAll($(w,"history-list"),(el)=>el.tagName==="LI"&&el.classList.contains("history-row"));
const btn=(r,l)=>find(r,(el)=>el.tagName==="BUTTON"&&el.textContent===l);
(async()=>{
  const w = await bootWalletPage({hash:"max", seed:(e)=>{const S=e.dbWalletStorage;
    for (const [u,n] of [["max",2],["anna",1]]) {const x=S.loadWallet(u); S.appendEvents(x,[S.newEvent(x,"d",n)]);}}});
  $(w,"mode-log").click(); $(w,"log-edit-toggle").checked=true; $(w,"log-edit-toggle").dispatch("change");
  btn(rows(w)[0],"Bearbeiten").click();
  let form=find(rows(w)[0],(el)=>el.tagName==="FORM");
  const amt=find(form,(el)=>el.tagName==="INPUT"&&el.type==="number");
  amt.value="7";
  w.location.hash="#anna"; await flushHashChanges(w);
  console.log("uid:", $(w,"uid").textContent);
  const r=rows(w); console.log("anna rows:", r.map(x=>find(x,(el)=>el.classList.contains("history-row-text")).textContent));
  form=find(r[0],(el)=>el.tagName==="FORM");
  console.log("form open on anna row:", !!form, form && find(form,(el)=>el.tagName==="INPUT"&&el.type==="number").value);
  if (form) { form.dispatch("submit"); await settle(); }
  const S=w.dbWalletStorage; const an=S.loadWallet("anna");
  console.log("anna events:", JSON.stringify(an.events.map(e=>({id:e.id,t:e.t,n:e.n,se:e.supersedes}))));
  console.log("status:", statusText(w));
})();
