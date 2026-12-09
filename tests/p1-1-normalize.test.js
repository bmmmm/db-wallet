// P1.1: event normalization in one place, amount ceiling (plan Anhang A2/A3).
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./harness");
const { makeActionsCtx } = require("./actions-ctx");


// What wallet-ui.js does on every open.
function reopen(S, userId, times) {
  let wallet;
  for (let i = 0; i < times; i++) {
    wallet = S.loadWallet(userId);
    S.ensureDeviceSeq(wallet);
    S.saveWallet(wallet);
  }
  return S.loadWallet(userId);
}

test("A2: an amount above 1e9 does not multiply on reopen", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const wallet = S.loadWallet("bob");
  S.appendEvents(wallet, [S.newEvent(wallet, "d", 2000000000)]);
  const after = reopen(S, "bob", 3);
  assert.equal(after.events.length, 1);
  assert.equal(after.events[0].n, w.dbWalletHelpers.MAX_EVENT_AMOUNT);
});

test("A2b: a second booking in the same session after a clamped one", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const wallet = S.loadWallet("bob");
  S.appendEvents(wallet, [S.newEvent(wallet, "d", 2000000000)]);
  S.appendEvents(wallet, [S.newEvent(wallet, "d", 1)]);
  assert.equal(reopen(S, "bob", 2).events.length, 2);
});

test("A3: imported non-normalized events stay at 3 across reopens", () => {
  const w = makeEnv({ deviceKey: "devB" });
  const S = w.dbWalletStorage;
  const I = w.dbWalletImportV2;
  const built = I.buildImportedWallet({
    userId: "bob",
    walletId: "AAAAAAAAAAAAAAAA",
    v: 2,
    events: [
      { id: "devA.1", t: "d", ts: 1700000000000 }, // no n
      { id: "devA.2", t: "d", n: "3", ts: 1700000060000 }, // n as string
      { id: "devA.3", t: "p", n: 1, ts: 1700000120000 }, // pay with n
    ],
  });
  S.ensureDeviceSeq(built.wallet);
  S.saveWallet(built.wallet);
  const counts = [];
  for (let i = 0; i < 4; i++) counts.push(reopen(S, built.userId, 1).events.length);
  assert.deepEqual(counts, [3, 3, 3, 3]);
  const evs = S.loadWallet(built.userId).events;
  assert.equal(evs.find((e) => e.id === "devA.1").n, 1);
  assert.equal(evs.find((e) => e.id === "devA.2").n, 3);
  assert.equal("n" in evs.find((e) => e.id === "devA.3"), false);
});

test("import keeps only whitelisted event fields", () => {
  const w = makeEnv({ deviceKey: "devB" });
  const I = w.dbWalletImportV2;
  const built = I.buildImportedWallet({
    userId: "bob",
    walletId: "AAAAAAAAAAAAAAAA",
    v: 2,
    events: [{ id: "devA.1", t: "d", n: 1, ts: 1700000000000, evil: "x", big: "y".repeat(100) }],
  });
  const ev = built.wallet.events[0];
  assert.deepEqual(Object.keys(ev).sort(), ["id", "n", "t", "ts"]);
});

test("collision on a FOREIGN device id: persisted wins, no re-mint", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const H = w.dbWalletHelpers;
  H.safeLocalStorageSetItem(
    "db-wallet:bob",
    JSON.stringify({
      userId: "bob", walletId: "AAAAAAAAAAAAAAAA", v: 2, seq: {},
      events: [{ id: "devB.1", t: "d", n: 1, ts: 1000 }],
      actionCodes: [], devices: [],
    }),
  );
  const stale = {
    userId: "bob", walletId: "AAAAAAAAAAAAAAAA", v: 2, seq: {},
    events: [{ id: "devB.1", t: "d", n: 2, ts: 1000 }],
    actionCodes: [], devices: [],
  };
  assert.equal(S.saveWallet(stale), true);
  const evs = S.loadWallet("bob").events;
  assert.equal(evs.length, 1);
  assert.equal(evs[0].id, "devB.1");
  assert.equal(evs[0].n, 1);
});

test("normalizeAmount caps at MAX_EVENT_AMOUNT", () => {
  const w = makeEnv();
  const AC = w.dbWalletActionCodes;
  const H = w.dbWalletHelpers;
  assert.equal(H.MAX_EVENT_AMOUNT, 1000000000);
  assert.equal(AC.normalizeAmount("100000000000000000000"), H.MAX_EVENT_AMOUNT);
  assert.equal(AC.normalizeAmount(1e20), H.MAX_EVENT_AMOUNT);
});

test("action code with amount 1e20: capped, export still works", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const AC = w.dbWalletActionCodes;
  const I = w.dbWalletImportV2;
  const wallet = S.loadWallet("anna");
  wallet.actionCodes.push(
    AC.buildActionCode({ type: "g", amount: "100000000000000000000", label: "X" }),
  );
  S.saveWallet(wallet);
  const loaded = S.loadWallet("anna");
  assert.equal(loaded.actionCodes[0].amount, w.dbWalletHelpers.MAX_EVENT_AMOUNT);
  const decoded = I.decodeImportV2Bytes(I.encodeImportV2Bytes(loaded, null));
  assert.equal(decoded.actionCodes[0].amount, w.dbWalletHelpers.MAX_EVENT_AMOUNT);
});

// E5: the UI limits (credit 999, drinks 99) sit far below MAX_EVENT_AMOUNT;
// an absurd input is refused, not clamped (p4-6 has the limits themselves).
test("bookCredit and editEntry refuse amounts beyond the limits", () => {
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  const wallet = S.loadWallet("anna");
  const c = makeActionsCtx(w, wallet);
  assert.equal(w.dbWalletActions.bookCredit(c.ctx, "5000000000"), false);
  let evs = S.loadWallet("anna").events;
  assert.equal(evs.length, 0);
  assert.match(c.state.alerts.join(" "), /Höchstens 999/);

  const old = S.newEvent(wallet, "d", 1);
  old.ts = Date.now() - 86400000;
  S.appendEvents(wallet, [old]);
  const date = w.dbWalletSummary.dateStrFromTimestamp(old.ts);
  const e = makeActionsCtx(w, wallet);
  assert.equal(w.dbWalletActions.editEntry(e.ctx, old.id, { date, amount: "7000000000" }), false);
  evs = S.loadWallet("anna").events;
  assert.equal(evs.find((x) => x.supersedes === old.id), undefined, "no replacement");
  assert.match(e.state.alerts.join(" "), /Höchstens 99\b/);
});

// H2.1: an own id near 2^53 (a crafted import with this device's key) must not
// lift the counter there — seq + 1 would no longer change and every booking
// would get the same id.
test("H2.1: an imported own id at 2^53-1 does not freeze the event counter", () => {
  const { persisted } = require("./harness");
  const w = makeEnv({ deviceKey: "devA" });
  const S = w.dbWalletStorage;
  let wal = S.loadWallet("dora");
  assert.equal(S.appendEvents(wal, [S.newEvent(wal, "d", 1)]), true);
  const big = Number.MAX_SAFE_INTEGER.toString(36);
  w.dbWalletImportV2.importRemoteWallet({ userId: "dora", walletId: wal.walletId, v: 2,
    events: [{ id: "devA." + big, t: "g", n: 1, ts: Date.now() - 1000 }] }, {});
  const ids = [];
  for (let i = 0; i < 2; i++) {
    wal = S.loadWallet("dora");
    const ev = S.newEvent(wal, "d", 1);
    assert.equal(S.appendEvents(wal, [ev]), true);
    ids.push(ev.id);
  }
  assert.notEqual(ids[0], ids[1]);
  for (const id of ids) assert.ok(w.dbWalletHelpers.parseCompactEventId(id).seq < 100, id);
  assert.equal(persisted(w.localStorage, "dora").v, 2);
});

// H2.3: a ts beyond the largest valid date (8.64e15) is corrupt like a
// negative one — stored as it is, it made every QR/link export throw.
test("H2.3: an imported ts beyond the largest date is clamped, the export still works", () => {
  for (const ts of [1e300, 8.64e15 + 1, "1e300"]) {
    const w = makeEnv({ deviceKey: "devA" });
    const S = w.dbWalletStorage;
    const I = w.dbWalletImportV2;
    let wal = S.loadWallet("dora");
    assert.equal(S.appendEvents(wal, [S.newEvent(wal, "d", 1)]), true);
    I.importRemoteWallet({ userId: "dora", walletId: wal.walletId, v: 2,
      events: [{ id: "devX.1", t: "d", n: 1, ts }] }, {});
    wal = S.loadWallet("dora");
    const ev = wal.events.find((e) => e.id === "devX.1");
    assert.ok(ev, `ts ${ts}: the event is kept`);
    assert.equal(ev.ts, 0, `ts ${ts}: clamped like a negative one`);
    assert.doesNotThrow(() => I.encodeImportV2Bytes(wal, null), `ts ${ts}`);
  }
});

// H5.2: a reserved name maps to "user-<name>" before the conflict check, so an
// import named "theme" never merges into another wallet called "user-theme".
test("an import with a reserved name keeps apart from a foreign user-<name>", () => {
  const w = makeEnv({ deviceKey: "devB" });
  const S = w.dbWalletStorage;
  const I = w.dbWalletImportV2;
  const mine = S.loadWallet("user-theme");
  assert.equal(S.appendEvents(mine, [S.newEvent(mine, "d", 2)]), true);
  const remote = { userId: "theme", walletId: "BBBBBBBBBBBBBBBB", v: 2, events: [{ id: "devA.1", t: "d", n: 1, ts: 1700000000000 }] };
  const built = I.buildImportedWallet(remote);
  assert.notEqual(built.userId, "user-theme");
  assert.match(built.userId, /^user-theme-/);
  const same = I.buildImportedWallet({ userId: "theme", walletId: mine.walletId, v: 2, events: [] });
  assert.equal(same.userId, "user-theme", "the same walletId joins it");
});

// H5.5: the name-conflict suffix comes from the imported walletId, unchecked;
// "<b>#x" made "anna-<b>#", which no hash can open. It goes through
// normalizeUserId like every other name.
test("the import's conflict suffix is a normalized name part", () => {
  const w = makeEnv({ deviceKey: "devB" });
  const S = w.dbWalletStorage;
  const I = w.dbWalletImportV2;
  assert.equal(S.saveWallet(S.loadWallet("anna")), true);
  const uid = I.importRemoteWallet({ userId: "anna", walletId: "<b>#x", v: 2, events: [] }, {});
  assert.equal(typeof uid, "string");
  assert.equal(w.dbWalletHelpers.normalizeUserId(uid), uid, `"${uid}" is a normalized name`);
  assert.notEqual(uid, "anna");
  assert.match(uid, /^anna-/);
});

// H6.1 (from "Offen geblieben"): a stored value that is no wallet object.
// "5", '"x"' and "true" made loadWallet throw (the page did not boot); "[1,2]"
// loaded, and a booking reported success while JSON.stringify of the array
// dropped it. Such a value counts like unreadable JSON: an empty wallet.
test("a stored value that is no object loads as an empty wallet; a booking sticks", () => {
  const { makeStorage } = require("./harness");
  for (const raw of ["5", '"x"', "true", "[1,2]"]) {
    const storage = makeStorage();
    storage.setItem("db-wallet:num", raw);
    const w = makeEnv({ storage, deviceKey: "devA" });
    const S = w.dbWalletStorage;
    const x = S.loadWallet("num");
    assert.equal(x.events.length, 0, raw);
    assert.equal(S.appendEvents(x, [S.newEvent(x, "d", 1)]), true, raw);
    assert.equal(S.loadWallet("num").events.length, 1, `${raw}: the booking was saved`);
  }
});
