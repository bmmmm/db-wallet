const { makeEnv } = require(require("path").resolve(__dirname, "../../..") + "/tests/harness.js");
const w = makeEnv({ deviceKey: "devA" });
const S = w.dbWalletStorage;
for (const name of ["theme", "registry", "device"]) {
  const ids = [];
  for (let visit = 1; visit <= 3; visit++) {
    const id = S.ensureNonReservedUserId(name);   // what index "Weiter" and wallet.html#<name> do
    const wal = S.loadWallet(id); S.appendEvents(wal, [S.newEvent(wal, "d", 1)]);
    ids.push(id);
  }
  console.log(`typed "${name}" three times -> wallets ${ids.join(", ")}`);
}
