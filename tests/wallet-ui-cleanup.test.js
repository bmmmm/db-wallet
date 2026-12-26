// wallet.html after the cleanup: what was removed stays removed, and what
// replaced it works. The classic #import: export button is gone (the QR
// export's compact link covers it); the raw view shows only the open wallet
// (the start page keeps "Alle Raw-Daten anzeigen").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { bootWalletPage } = require("./wallet-page");
const { REPO, settle, waitFor } = require("./harness");

const read = (f) => fs.readFileSync(path.join(REPO, f), "utf8");

function seedTwo(e) {
  const S = e.dbWalletStorage;
  for (const id of ["anna", "max"]) {
    const x = S.loadWallet(id);
    S.appendEvents(x, [S.newEvent(x, "d", 1)]);
  }
}

test("no classic export link and no all-wallets raw toggle on wallet.html", () => {
  const html = read("wallet.html");
  assert.doesNotMatch(html, /id="btn-export-link"/);
  assert.doesNotMatch(html, /raw-toggle/);
  // The placeholders for the 2026-11-17 wallet-ui.js went with the release
  // after 2026-11-25 (TODO.md).
  for (const f of ["wallet.html", "wallet-ui.js", "wallet-history-ui.js", "style.css"]) {
    assert.doesNotMatch(read(f), /raw-scope/, f);
  }
  assert.doesNotMatch(read("wallet-export-ui.js"), /#import:|btnExportLink\b/);
  assert.doesNotMatch(read("wallet-history-ui.js"), /getAllWallets|rawScope/);
});

test("Raw-Log shows the open wallet only", async () => {
  const w = await bootWalletPage({ hash: "max", seed: seedTwo });
  w.document.getElementById("mode-raw").click();
  const raw = JSON.parse(w.document.getElementById("history").textContent);
  assert.equal(raw.userId, "max");
  assert.equal(raw.events.length, 1);
  assert.equal(raw.anna, undefined);
  // A booking refreshes it (the cache is dropped on every change).
  w.document.getElementById("btn-drink").click();
  assert.equal(JSON.parse(w.document.getElementById("history").textContent).events.length, 2);
});

test("the QR export keeps no copy of the link in sessionStorage", async () => {
  const w = await bootWalletPage({ hash: "max", seed: seedTwo });
  const doc = w.document;
  doc.getElementById("btn-export").click();
  doc.getElementById("btn-export-link-qr").click();
  await waitFor(() => doc.getElementById("qr-url").value, "qr url");
  const url = doc.getElementById("qr-url").value;
  assert.match(url, /#i2:/);
  const ss = w.sessionStorage;
  for (let i = 0; i < ss.length; i++) {
    assert.doesNotMatch(String(ss.getItem(ss.key(i))), /#i2/, ss.key(i));
  }
  // A second click builds the link again (fresh device "last seen").
  doc.getElementById("btn-export-link-qr").click();
  assert.equal(doc.getElementById("qr-url").value, "", "cleared while building");
  await waitFor(() => doc.getElementById("qr-url").value, "qr url");
  assert.match(doc.getElementById("qr-url").value, /#i2:/);
});

test("both exports run the same preparation: device stamped, saved once", async () => {
  const { makeStorage } = require("./harness");
  const storage = makeStorage();
  const w = await bootWalletPage({ hash: "max", storage, seed: seedTwo });
  const lastSeen = () => {
    const stored = JSON.parse(storage.getItem(w.dbWalletHelpers.STORAGE_PREFIX + "max"));
    return stored.devices.find((d) => d.deviceKey === "devA").lastSeenAt;
  };
  let saves = 0;
  const setItem = storage.setItem.bind(storage);
  storage.setItem = (k, v) => {
    if (k === w.dbWalletHelpers.STORAGE_PREFIX + "max") saves++;
    return setItem(k, v);
  };
  const D = w._eval("Date");
  const realNow = D.now;
  const before = lastSeen();
  D.now = () => before + 60000;
  w.dbWalletHelpers.downloadBlob = () => true;
  w.document.getElementById("btn-export-json").click();
  assert.equal(lastSeen(), before + 60000);
  assert.equal(saves, 1);
  D.now = () => before + 120000;
  w.document.getElementById("btn-export-link-qr").click();
  await waitFor(() => w.document.getElementById("qr-url").value, "qr url");
  assert.equal(lastSeen(), before + 120000);
  assert.equal(saves, 2);
  D.now = realNow;
});

// H5.4: the Raw-Log follows every save, not only bookings: a device pick, the
// sync line's "passt" and an export saved the wallet while the raw view kept
// the old text.
test("Raw-Log shows the stored wallet after a device pick and an export", async () => {
  const { find, findAll } = require("./fake-dom");
  const w = await bootWalletPage({ hash: "max", seed: seedTwo });
  const doc = w.document;
  const raw = () => JSON.parse(doc.getElementById("history").textContent);
  const stored = () => JSON.parse(JSON.stringify(w.dbWalletStorage.loadWallet("max")));
  doc.getElementById("mode-raw").click();
  const sel = doc.getElementById("device-symbol-selector");
  find(sel, (el) => el.tagName === "BUTTON" && el.classList.contains("device-toggle")).click();
  findAll(sel, (el) => el.tagName === "BUTTON" && el.classList.contains("device-symbol"))[2].click();
  await settle();
  assert.deepEqual(raw().devices, stored().devices, "after the device pick");

  doc.getElementById("btn-export").click();
  doc.getElementById("btn-export-link-qr").click();
  await waitFor(() => doc.getElementById("qr-url").value, "qr url");
  assert.deepEqual(raw().devices, stored().devices, "after the export");
});

test("a broken action-code panel is logged, booking still works", async () => {
  const warnings = [];
  const w = await bootWalletPage({
    hash: "max",
    seed: seedTwo,
    beforeBoot: (e) => {
      e.console = Object.assign({}, console, { warn: (m) => warnings.push(String(m)) });
      e.dbWalletActionCodesUI.initActionCodesUi = () => {
        throw new Error("broken");
      };
    },
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /action codes/);
  w.document.getElementById("btn-drink").click();
  assert.equal(w.dbWalletStorage.loadWallet("max").events.length, 2);
});
