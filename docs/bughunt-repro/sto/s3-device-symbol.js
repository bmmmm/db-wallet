const { makeEnv, makeStorage, plain, persisted } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const storage = makeStorage();
const A = makeEnv({ storage, deviceKey: "devA" });
const B = makeEnv({ storage });
const SA = A.dbWalletStorage, SB = B.dbWalletStorage;
const wA = SA.loadWallet("dora"); SA.touchLocalDevice(wA); SA.saveWallet(wA);
const wB = SB.loadWallet("dora"); // second tab opened
// tab A picks a device symbol
SA.setLocalDeviceSymbol(wA, "M"); console.log("A save:", SA.saveWallet(wA));
console.log("stored after A:", JSON.stringify(persisted(storage, "dora").devices));
// stale tab B books a drink
console.log("B book:", SB.appendEvents(wB, [SB.newEvent(wB, "d", 1)]));
console.log("stored after B:", JSON.stringify(persisted(storage, "dora").devices));
console.log("fresh load symbol:", SB.getLocalDeviceSymbol(SB.loadWallet("dora")) || "(none)");
