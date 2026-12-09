// H4.2 (E10): an action code never books more than a booking by hand allows
// (LIMITS: 99 drinks, 999 credit; a global credit code up to 100). Refused at
// create, edit and redeem; what is stored or imported stays as it is.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv, makeStorage, plain, settle } = require("./harness");
const { bootWalletPage, flushHashChanges, statusText } = require("./wallet-page");
const { makeFakeDocument, button, find } = require("./fake-dom");

test("one source for the limits, before action-codes.js", () => {
  const w = makeEnv();
  assert.deepEqual(plain(w.dbWalletHelpers.BOOKING_LIMITS), { drinkMax: 99, creditMax: 999, drinkConfirmFrom: 20 });
  assert.equal(w.dbWalletActions.LIMITS, w.dbWalletHelpers.BOOKING_LIMITS);
});

test("create and edit refuse amounts over the limit or not whole, nothing clamped", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const AC = w.dbWalletActionCodes;
  const wallet = w.dbWalletStorage.loadWallet("max");
  const refused = (change) => {
    const r = AC.createActionCode(wallet, change);
    assert.ok(r && typeof r.error === "string" && r.error, JSON.stringify(change));
    assert.equal(r.wallet, undefined);
    return r.error;
  };
  assert.match(refused({ scope: "local", type: "d", amount: "500" }), /99/);
  assert.match(refused({ scope: "local", type: "d", amount: "1e9" }), /Ungültige Menge/);
  assert.match(refused({ scope: "local", type: "d", amount: "2.5" }), /Ungültige Menge/);
  assert.match(refused({ scope: "local", type: "d", amount: "0" }), /Ungültige Menge/);
  assert.match(refused({ scope: "local", type: "g", amount: 1000 }), /999/);
  assert.match(refused({ scope: "global", type: "d", amount: "100" }), /99/);
  assert.match(refused({ scope: "global", type: "g", amount: "101" }), /100/);
  for (const [scope, type, amount] of [["local", "d", "99"], ["local", "g", "999"], ["global", "d", "99"], ["global", "g", "100"]]) {
    const r = AC.createActionCode(wallet, { scope, type, amount });
    assert.ok(r && r.wallet && r.code, `${scope} ${type} ${amount}`);
    assert.equal(r.code.amount, Number(amount));
  }
  const made = AC.createActionCode(wallet, { scope: "local", type: "g", amount: "10" });
  const ed = AC.editActionCode(made.wallet, made.code.id, { scope: "local", type: "d", amount: "500" });
  assert.match(ed.error, /99/);
  const conv = AC.editActionCode(made.wallet, made.code.id, { scope: "global", type: "g", amount: "500" });
  assert.match(conv.error, /100/);
});

test("acg: with 100 drinks is no booking any more; 100 credit still is", () => {
  const AC = makeEnv().dbWalletActionCodes;
  assert.equal(AC.globalPayloadAction({ v: 1, t: "d", n: 100 }), null);
  assert.deepEqual(plain(AC.globalPayloadAction({ v: 1, t: "d", n: 99 })), { type: "d", amount: 99, label: "" });
  assert.deepEqual(plain(AC.globalPayloadAction({ v: 1, t: "g", n: 100 })), { type: "g", amount: 100, label: "" });
});

function seedStoredCode(storage, code) {
  const e = makeEnv({ storage, deviceKey: "devA" });
  const S = e.dbWalletStorage;
  const AC = e.dbWalletActionCodes;
  const wallet = S.loadWallet("anna");
  wallet.actionCodes = [Object.assign(AC.buildActionCode({ type: "d", amount: 1 }), code)];
  wallet.globalActionCodes = [
    { id: "global:big", label: "Runde", amount: 100, type: "d", scope: "global", createdAt: 1000, updatedAt: 1000 },
  ];
  S.saveWallet(wallet);
  const stored = S.loadWallet("anna");
  return {
    ac: AC.encodeActionHash(AC.buildActionPayload(stored, stored.actionCodes[0])),
    acg: AC.buildActionUrl(stored, stored.globalActionCodes[0], "").slice(1),
    stored,
  };
}

test("a stored code over the limit books nothing and asks for an edit; it stays stored", async () => {
  const storage = makeStorage();
  const { ac, acg, stored } = seedStoredCode(storage, { amount: 500, label: "Fass" });
  assert.equal(stored.actionCodes[0].amount, 500, "stored as it is");
  assert.equal(stored.globalActionCodes[0].amount, 100, "stored as it is");
  assert.ok(acg.startsWith("acg:"), "the card still has its QR link");
  const w = await bootWalletPage({ storage, hash: "anna" });
  w.location.hash = "#" + ac;
  await flushHashChanges(w);
  assert.equal(w.dbWalletStorage.loadWallet("anna").events.length, 0);
  assert.match(statusText(w), /bearbeiten/);
  assert.equal(w.location.hash, "#anna");

  w.location.hash = "#" + acg;
  await flushHashChanges(w);
  assert.equal(w.dbWalletStorage.loadWallet("anna").events.length, 0);
  assert.match(statusText(w), /99/);
  assert.equal(w.location.hash, "#anna");
  const after = w.dbWalletStorage.loadWallet("anna");
  assert.equal(after.actionCodes[0].amount, 500);
  assert.equal(after.globalActionCodes[0].amount, 100);
});

test("an imported code over the limit stays as it is", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const AC = w.dbWalletActionCodes;
  const code = { id: "c1", label: "Fass", amount: 500, type: "d", key: "k".repeat(24), createdAt: 1000, updatedAt: 1000 };
  const merged = AC.mergeActionCodes([], [code]);
  assert.equal(merged[0].amount, 500);
});

function panel() {
  const w = makeEnv({ deviceKey: "devA", document: makeFakeDocument() });
  const S = w.dbWalletStorage;
  S.saveWallet(S.loadWallet("anna"));
  let current = S.loadWallet("anna");
  const container = w.document.createElement("div");
  const ui = w.dbWalletActionCodesUI.initActionCodesUi({
    container,
    getWallet: () => current,
    persistWallet: (next) => {
      current = next;
      return S.saveWallet(current);
    },
    getBaseUrl: () => "https://example.invalid/wallet.html",
  });
  const asked = [];
  let answer = true;
  w.confirm = (m) => {
    asked.push(String(m));
    return answer;
  };
  const amountInput = () => find(container, (el) => el.tagName === "INPUT" && el.type === "number");
  return {
    w, S, container, ui, asked, amountInput,
    answer(v) {
      answer = v;
    },
    codes: () => S.loadWallet("anna").actionCodes,
  };
}

test("the form refuses 500 drinks with a message and keeps the form", async () => {
  const t = panel();
  button(t.container, "Neuer Action Code").click();
  button(t.container, "🥤 Trinken").click();
  t.amountInput().value = "500";
  button(t.container, "Speichern").click();
  await settle();
  assert.equal(t.codes().length, 0);
  assert.match(plain(t.w._alerts).join(" "), /99/);
  assert.ok(t.amountInput(), "the form stays open");
  assert.deepEqual(t.asked, []);
});

test("the form asks once from 20 drinks; no means nothing saved", async () => {
  const t = panel();
  button(t.container, "Neuer Action Code").click();
  button(t.container, "🥤 Trinken").click();
  t.amountInput().value = "20";
  t.answer(false);
  button(t.container, "Speichern").click();
  await settle();
  assert.equal(t.asked.length, 1);
  assert.match(t.asked[0], /20 Getränke/);
  assert.equal(t.codes().length, 0);
  t.answer(true);
  button(t.container, "Speichern").click();
  await settle();
  assert.equal(t.asked.length, 2);
  assert.equal(t.codes().length, 1);
  assert.equal(t.codes()[0].amount, 20);
});

test("credit codes and drink codes below 20 save without a question", async () => {
  const t = panel();
  button(t.container, "Neuer Action Code").click();
  button(t.container, "💰 Guthaben").click();
  t.amountInput().value = "500";
  button(t.container, "Speichern").click();
  await settle();
  assert.deepEqual(t.asked, []);
  assert.equal(t.codes()[0].amount, 500);
  assert.equal(t.codes()[0].type, "g");
});
