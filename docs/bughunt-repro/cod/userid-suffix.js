// JSON import (import: link) with an invalid walletId into a device that has
// "anna": the collision suffix comes from the raw walletId, unsanitized.
const { makeEnv, plain } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const B = makeEnv({ deviceKey: "devB" });
const I = B.dbWalletImportV2, S = B.dbWalletStorage;
const w = S.loadWallet("anna"); S.saveWallet(w);
const uid = I.importRemoteWallet({ userId: "anna", walletId: "<b>#x", v: 2, events: [] }, {});
console.log("new userId:", JSON.stringify(uid), "normalized form:", B.dbWalletHelpers.normalizeUserId(uid));
console.log("route of its hash:", plain(B.dbWalletHashRouter ? B.dbWalletHashRouter.classifyHash(uid) : "no router"));
console.log("hash now:", B.location.hash);
