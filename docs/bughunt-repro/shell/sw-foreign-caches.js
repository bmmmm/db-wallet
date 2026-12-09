// Activate of db-wallet's SW on the shared origin bmmmm.github.io deletes caches of other Pages projects.
const fs = require("fs"), vm = require("vm");
const SRC = fs.readFileSync(require("path").resolve(__dirname, "../../..") + "/service-worker.js", "utf8");
const stores = new Map([["other-app-v7", {}], ["workbox-precache-v2-https://bmmmm.github.io/other/", {}], ["db-wallet-v2-old", {}]]);
const handlers = {};
const ctx = {
  caches: { keys: async () => Array.from(stores.keys()), delete: async (k) => stores.delete(k), open: async () => ({}) },
  Promise, console, URL, setTimeout, clearTimeout,
};
ctx.self = { location: { origin: "https://bmmmm.github.io" }, addEventListener: (t, f) => (handlers[t] = f),
  clients: { claim: async () => {} }, skipWaiting: async () => {} };
vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const VERSION = vm.runInContext("VERSION", ctx);
stores.set(VERSION, {});
(async () => {
  const waits = [];
  handlers.activate({ waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  console.log("caches after activate:", JSON.stringify(Array.from(stores.keys())));
})();
