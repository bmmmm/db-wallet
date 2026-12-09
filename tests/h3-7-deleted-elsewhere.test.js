// H3.7: a wallet deleted in another tab. The open wallet page switches to the
// no-wallet state with a notice instead of showing 0/0/0, takes the name out
// of the address bar (a reload would create it anew) and saves nothing more;
// the next booking used to re-create it empty with a new walletId.
const test = require("node:test");
const assert = require("node:assert/strict");
const { bootWalletPage, flushHashChanges, seedOpen, statusText } = require("./wallet-page");
const { makeStorage, persisted, settle } = require("./harness");

const $ = (w, id) => w.document.getElementById(id);
const noticeText = (w) => {
  const el = $(w, "global-action-message");
  return el ? el.textContent : "";
};

test("a wallet deleted in another tab: notice, no-wallet state, nothing saved", async () => {
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedOpen(3) });
  assert.equal($(w, "unpaid").textContent, "3");
  storage.removeItem("db-wallet:max");
  w._dispatch("storage", { key: "db-wallet:max", newValue: null });
  await settle();
  assert.equal(w.document.body.dataset.noWallet, "1");
  assert.match(noticeText(w), /„max“ wurde in einem anderen Tab gelöscht/);
  assert.equal(w.location.hash, "", "a reload must not re-create the wallet");

  $(w, "btn-drink").click();
  await settle();
  assert.equal(persisted(storage, "max"), null, "the old tab saved nothing");
});

test("after the delete a link to a wallet loads the page anew", async () => {
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedOpen(1) });
  storage.removeItem("db-wallet:max");
  w._dispatch("storage", { key: "db-wallet:max", newValue: null });
  await settle();
  const before = w._nav.pageLoads.length;
  w.location.hash = "max";
  await flushHashChanges(w);
  await settle();
  assert.equal(w._nav.pageLoads.length, before + 1, "a fresh boot, not a switch in the stale page");
  assert.equal(persisted(storage, "max"), null);
});

test("a change (not a delete) in another tab still just reloads the wallet", async () => {
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedOpen(1) });
  const raw = storage.getItem("db-wallet:max");
  w._dispatch("storage", { key: "db-wallet:max", newValue: raw });
  await settle();
  assert.equal(w.document.body.dataset.noWallet, undefined);
  assert.doesNotMatch(statusText(w), /gelöscht/);
});

test("a page restored from the bfcache notices the delete as well", async () => {
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedOpen(1) });
  storage.removeItem("db-wallet:max");
  w._dispatch("pageshow", { persisted: true });
  await settle();
  assert.equal(w.document.body.dataset.noWallet, "1");
  assert.match(noticeText(w), /in einem anderen Tab gelöscht/);
});
