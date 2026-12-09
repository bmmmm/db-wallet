const R=require("path").resolve(__dirname, "../../..") + "/tests/";
const { bootWalletPage, statusText } = require(R+"wallet-page.js");
const { settle } = require(R+"harness.js");
(async () => {
for (const v of ["1e2", "0", "-5", "2.5", "99.9", "150"]) {
  const w = await bootWalletPage({ hash: "max" });
  w.confirm = () => true;
  w.document.getElementById("amount").value = v;
  w.document.getElementById("btn-drink").click(); await settle();
  console.log(JSON.stringify(v).padEnd(7), "-> unpaid", w.document.getElementById("unpaid").textContent, "|", statusText(w));
}
})();
