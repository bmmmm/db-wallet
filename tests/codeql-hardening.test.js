// CodeQL findings of 2026-12-09 (js/insecure-randomness, js/xss-through-dom):
// every random value comes from crypto.getRandomValues, and a navigation to
// another page sets the fragment through URL, never by concatenating into href.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { makeEnv, REPO } = require("./harness");

const appScripts = fs.readdirSync(REPO).filter((f) => f.endsWith(".js"));

test("no app script uses Math.random", () => {
  const offenders = appScripts.filter((f) =>
    /Math\.random\s*\(/.test(fs.readFileSync(path.join(REPO, f), "utf8")),
  );
  assert.deepEqual(offenders, []);
});

test("randomId/randomToken/randomWalletId draw from crypto only, in their alphabet", () => {
  const w = makeEnv();
  w._eval("Math.random = () => { throw new Error('Math.random called'); };");
  const H = w.dbWalletHelpers;
  for (let i = 0; i < 200; i++) {
    assert.match(H.randomId(), /^[a-z0-9]{6}$/);
    assert.match(H.randomId(9), /^[a-z0-9]{9}$/);
    assert.match(H.randomToken(), /^[A-Za-z0-9]{18}$/);
    assert.match(H.randomToken(10), /^[A-Za-z0-9]{10}$/);
    assert.match(H.randomWalletId(), /^[A-Za-z0-9_-]{16}$/);
  }
});

test("randomToken has no modulo bias towards the first characters", () => {
  const w = makeEnv();
  const H = w.dbWalletHelpers;
  const counts = Object.create(null);
  const draws = 62 * 400;
  const s = H.randomToken(draws);
  for (const c of s) counts[c] = (counts[c] || 0) + 1;
  // With `byte % 62` the first 8 characters come up 5/4 as often (~500 vs ~400).
  const head = "abcdefgh".split("").reduce((n, c) => n + (counts[c] || 0), 0) / 8;
  const tail = "stuvwxyz".split("").reduce((n, c) => n + (counts[c] || 0), 0) / 8;
  assert.ok(head / tail < 1.15, `head ${head} tail ${tail}`);
});

test("pageHref keeps the page and puts any text only into the fragment", () => {
  const w = makeEnv({ url: "https://example.invalid/app/index.html#x" });
  const H = w.dbWalletHelpers;
  assert.equal(H.pageHref("wallet.html", "anna"), "https://example.invalid/app/wallet.html#anna");
  assert.equal(H.pageHref("wallet.html", "#anna"), "https://example.invalid/app/wallet.html#anna");
  assert.equal(H.pageHref("wallet.html", ""), "https://example.invalid/app/wallet.html");
  assert.equal(H.pageHref("preview.html", "i2:AbC-_"), "https://example.invalid/app/preview.html#i2:AbC-_");
  const evil = new URL(H.pageHref("wallet.html", "javascript:alert(1)"));
  assert.equal(evil.protocol, "https:");
  assert.equal(evil.pathname, "/app/wallet.html");
  assert.equal(evil.hash, "#javascript:alert(1)");
});

test("no page navigation concatenates a value into location.href", () => {
  const offenders = [];
  for (const f of appScripts) {
    const src = fs.readFileSync(path.join(REPO, f), "utf8");
    for (const m of src.matchAll(/location\.href\s*=\s*[^;]*\+/g)) offenders.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(offenders, []);
});
