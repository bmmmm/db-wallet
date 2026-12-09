const R = require("path").resolve(__dirname, "../../..") + "/tests/";
const { makeEnv, plain } = require(R + "harness.js");
const w = makeEnv({});
const AC = w.dbWalletActionCodes;
const lbl = "Bier 🍺 ü ß \u0007 " + "x".repeat(53) + "🍺🍺";
const h = AC.encodeGlobalActionHash({ v: 1, t: "g", n: 3, l: lbl });
const d = AC.decodeGlobalActionHash(h);
console.log("roundtrip label equal:", d && d.l === lbl.trim().slice(0, 64), "len", d && d.l.length, "last code unit lone surrogate:", d && /[\ud800-\udbff]$/.test(d.l));
// string amounts
for (const n of ["5.7", "50abc", "1e3", 2.5, "0x10"]) console.log("n=", JSON.stringify(n), "->", JSON.stringify(plain(AC.globalPayloadAction({ v: 1, t: "d", n }))));
