(function () {
  const helpers = window.dbWalletHelpers || null;
  if (!helpers) return;

  const {
    STORAGE_PREFIX,
    REGISTRY_KEY,
    randomId,
    randomWalletId,
    loadRegistry,
    saveRegistry,
    safeParse,
    safeLocalStorageGetItem,
    safeLocalStorageSetItem,
    cmpStr,
    formatCompactEventId,
    isReservedHashPrefix,
  } = helpers;

  const themeApi = window.dbWalletTheme || null;

  const DEVICE_KEY_STORAGE = "db-wallet:device";
  const THEME_KEY_STORAGE =
    themeApi && typeof themeApi.THEME_KEY === "string"
      ? themeApi.THEME_KEY
      : "db-wallet:theme";

  function isReservedStorageKey(key) {
    return (
      key === REGISTRY_KEY ||
      key === DEVICE_KEY_STORAGE ||
      key === THEME_KEY_STORAGE
    );
  }

  function isValidUserId(userId) {
    const raw = typeof userId === "string" ? userId.trim() : "";
    return !!raw && !isReservedHashPrefix(raw);
  }

  function userIdExists(userId) {
    if (!userId) return false;
    return !!safeLocalStorageGetItem(STORAGE_PREFIX + userId);
  }

  function makeUniqueUserId(base) {
    let candidate = base;
    let i = 2;
    while (userIdExists(candidate)) {
      candidate = `${base}-${i}`;
      i++;
    }
    return candidate;
  }

  function ensureNonReservedUserId(userId) {
    const raw = String(userId || "").trim();
    if (!raw) {
      return makeUniqueUserId("user-" + randomId());
    }
    // A reserved name maps to "user-<name>" for good, so typing "theme"
    // again opens that wallet instead of making user-theme-2, -3, … (H5.2).
    if (isReservedHashPrefix(raw) || isReservedStorageKey(STORAGE_PREFIX + raw)) {
      return "user-" + raw;
    }
    return raw;
  }

  // When storage is unavailable (private mode / quota) the generated key can't be
  // persisted; cache it in memory so every call within the session returns the
  // same device key instead of a fresh random one each time (which would break
  // seq monotonicity and fabricate phantom devices in the event log).
  let fallbackDeviceKey = null;

  function getDeviceKey() {
    const existing = safeLocalStorageGetItem(DEVICE_KEY_STORAGE);
    if (existing) return existing;
    if (fallbackDeviceKey) return fallbackDeviceKey;
    const created = randomWalletId(6);
    safeLocalStorageSetItem(DEVICE_KEY_STORAGE, created);
    fallbackDeviceKey = created;
    return created;
  }

  const DEVICE_SYMBOLS = helpers.DEVICE_SYMBOLS;

  function normalizeDeviceSymbol(input) {
    const raw = String(input || "").trim();
    if (!raw) return "";
    const ch = raw[0];
    return DEVICE_SYMBOLS.includes(ch) ? ch : "";
  }

  function clampTs(value) {
    const n = typeof value === "number" && Number.isFinite(value) ? value : NaN;
    const ts = Number.isFinite(n) ? Math.floor(n) : 0;
    return ts > 0 ? ts : 0;
  }

  function ensureWalletDevices(wallet) {
    if (!wallet || typeof wallet !== "object") return [];
    const raw = wallet.devices;
    const arr = Array.isArray(raw) ? raw : [];

    const byKey = new Map();
    for (const d of arr) {
      if (!d || typeof d !== "object") continue;
      const deviceKey =
        typeof d.deviceKey === "string" ? d.deviceKey.trim() : "";
      if (!deviceKey) continue;
      const lastSeenAt = clampTs(d.lastSeenAt);
      const symbol = normalizeDeviceSymbol(d.symbol) || null;

      const existing = byKey.get(deviceKey);
      if (!existing) {
        byKey.set(deviceKey, { deviceKey, symbol, lastSeenAt });
        continue;
      }
      const nextLastSeenAt = Math.max(existing.lastSeenAt, lastSeenAt);
      let nextSymbol = existing.symbol;
      if (lastSeenAt > existing.lastSeenAt) {
        nextSymbol = symbol;
      } else if (lastSeenAt === existing.lastSeenAt) {
        if (!nextSymbol && symbol) nextSymbol = symbol;
      }
      byKey.set(deviceKey, {
        deviceKey,
        symbol: nextSymbol,
        lastSeenAt: nextLastSeenAt,
      });
    }

    const items = Array.from(byKey.values()).sort((a, b) => {
      if (a.lastSeenAt !== b.lastSeenAt) return b.lastSeenAt - a.lastSeenAt;
      return cmpStr(a.deviceKey, b.deviceKey);
    });

    // Deterministic symbol de-duplication:
    // Keep the symbol on the most recently seen device; others become unassigned (null).
    const taken = new Set();
    for (const d of items) {
      if (d.symbol && !taken.has(d.symbol)) {
        taken.add(d.symbol);
      } else if (d.symbol) {
        d.symbol = null;
      }
    }

    // Auto-evict to max 6 (drop oldest; deterministic ties by deviceKey).
    // Always keep the local device, even if 6+ imported devices are more recent —
    // otherwise this device's chosen symbol vanishes after a sync.
    const MAX_DEVICES = 6;
    let trimmed;
    if (items.length <= MAX_DEVICES) {
      trimmed = items;
    } else {
      const localKey = getDeviceKey();
      const localIdx = items.findIndex((d) => d.deviceKey === localKey);
      if (localIdx >= MAX_DEVICES) {
        // Local device would be evicted by recency — pin it in, dropping the
        // oldest of the otherwise-kept devices instead.
        trimmed = items.slice(0, MAX_DEVICES - 1);
        trimmed.push(items[localIdx]);
      } else {
        trimmed = items.slice(0, MAX_DEVICES);
      }
    }
    wallet.devices = trimmed;
    return trimmed;
  }

  function getLocalDeviceSymbol(wallet) {
    if (!wallet || typeof wallet !== "object") return "";
    const deviceKey = getDeviceKey();
    const devices = ensureWalletDevices(wallet);
    const entry = devices.find((d) => d && d.deviceKey === deviceKey);
    return entry && entry.symbol ? entry.symbol : "";
  }

  function setLocalDeviceSymbol(wallet, symbol) {
    const normalized = normalizeDeviceSymbol(symbol);
    if (!normalized) return false;
    if (!wallet || typeof wallet !== "object") return false;
    const deviceKey = getDeviceKey();
    const devices = ensureWalletDevices(wallet);
    const now = Date.now();

    const existingIdx = devices.findIndex(
      (d) => d && d.deviceKey === deviceKey,
    );
    const nextEntry = { deviceKey, symbol: normalized, lastSeenAt: now };
    const next = devices.slice();
    if (existingIdx >= 0) next[existingIdx] = nextEntry;
    else next.unshift(nextEntry);
    wallet.devices = next;
    ensureWalletDevices(wallet);
    return true;
  }

  function touchLocalDevice(wallet) {
    if (!wallet || typeof wallet !== "object") return false;
    const deviceKey = getDeviceKey();
    const devices = ensureWalletDevices(wallet);
    const now = Date.now();

    const idx = devices.findIndex((d) => d && d.deviceKey === deviceKey);
    if (idx >= 0) {
      devices[idx] = {
        deviceKey,
        symbol: devices[idx].symbol || null,
        lastSeenAt: now,
      };
    } else {
      devices.unshift({ deviceKey, symbol: null, lastSeenAt: now });
    }
    wallet.devices = devices;
    ensureWalletDevices(wallet);
    return true;
  }

  function mergeWalletDevices(wallet, remoteDevices) {
    if (!wallet || typeof wallet !== "object") return [];
    const local = ensureWalletDevices(wallet);
    const remote = Array.isArray(remoteDevices) ? remoteDevices : [];
    wallet.devices = local.concat(remote);
    return ensureWalletDevices(wallet);
  }

  const parseCompactEventId = helpers.parseCompactEventId;

  // Highest seq already used by a device across the wallet's events. Shared by
  // ensureDeviceSeq and nextEventId so both agree on where the next id starts.
  // Seqs from EDIT_SEQ_LIMIT up do not count (H2.1): a migrated v1 id whose
  // prefix is this device's key, or a crafted import near 2^53, where seq + 1
  // would no longer change and every booking would get the same id.
  function maxSeqForDevice(wallet, deviceKey) {
    let maxSeq = 0;
    for (const e of (wallet && wallet.events) || []) {
      const parsed = parseCompactEventId(e && e.id);
      if (
        parsed &&
        parsed.deviceKey === deviceKey &&
        parsed.seq < helpers.EDIT_SEQ_LIMIT &&
        parsed.seq > maxSeq
      ) {
        maxSeq = parsed.seq;
      }
    }
    return maxSeq;
  }

  function ensureDeviceSeq(wallet) {
    if (!wallet || typeof wallet !== "object") return;
    const deviceKey = getDeviceKey();
    if (!wallet.seq || typeof wallet.seq !== "object") {
      wallet.seq = {};
    }

    const maxSeq = maxSeqForDevice(wallet, deviceKey);

    const current = wallet.seq[deviceKey];
    const currentNum =
      typeof current === "number" && Number.isFinite(current)
        ? Math.floor(current)
        : 0;
    if (currentNum <= maxSeq) {
      wallet.seq[deviceKey] = maxSeq + 1;
    }
  }

  // The tombstone of a delete/undo: `refId` is the entry's root id. Its ts
  // counts nowhere (P5.5: the fold ignores the order of tombstones, undo
  // finds the newest own event by seq), so it is simply now.
  // opts.rowDelete marks the tombstone of a deleted history row (`del: 1`):
  // the next undo asks only after such a deletion, not after an undo (H3.5).
  // The mark is local — the codec writes only id/t/ref/ts and the import
  // whitelist drops it — so it matters only for this device's own events.
  function buildTombstoneEvent(wallet, refId, opts) {
    const ref = typeof refId === "string" ? refId.trim() : "";
    if (!ref) return null;
    const ev = {
      id: nextEventId(wallet),
      t: "x",
      ref,
      ts: Date.now(),
    };
    if (opts && opts.rowDelete) ev.del = 1;
    return ev;
  }

  // This device's newest event: the one with the highest seq on its deviceKey
  // (ids are minted in increasing seq order), or null. Seqs from
  // EDIT_SEQ_LIMIT up (a migrated v1 id with this device's key) were not
  // minted here (maxSeqForDevice).
  function lastOwnEvent(events) {
    const deviceKey = getDeviceKey();
    let best = null;
    let bestSeq = 0;
    for (const e of events || []) {
      const parsed = e && helpers.parseCompactEventId(e.id);
      if (
        parsed &&
        parsed.deviceKey === deviceKey &&
        parsed.seq < helpers.EDIT_SEQ_LIMIT &&
        parsed.seq > bestSeq
      ) {
        best = e;
        bestSeq = parsed.seq;
      }
    }
    return best;
  }

  // Pure resolution of what an undo would act on — shared by undoLastEvent and
  // the UI's pre-undo confirm so the confirm always matches the actual outcome.
  // Returns { type: "undo", id, event, afterDeletion } or null if nothing to
  // undo: `event` is the newest visible entry, `id` its ROOT id (what the
  // tombstone refs, so the whole edit chain goes). Undo is MONOTONIC (it removes the last effective entry); it never
  // neutralizes its own trailing tombstone, otherwise repeated presses would
  // ping-pong the last entry instead of walking back through the log. The
  // afterDeletion flag lets the UI confirm when the previous action was a delete
  // (so removing a *different* visible entry isn't silent — the finding's gap).
  function resolveUndoTarget(wallet) {
    if (!wallet || typeof wallet !== "object") return null;
    const events = Array.isArray(wallet.events) ? wallet.events : [];
    if (!events.length) return null;

    const sorted = events.slice().sort(helpers.compareEventsByTime);
    // Read at call time: wallet.html loads wallet-summary.js after this file.
    const summaryApi = window.dbWalletSummary;
    const tomb = summaryApi.applyTombstones(sorted);
    const effective = tomb.effectiveEvents;
    if (!effective.length) return null;
    const target = effective[effective.length - 1];
    if (!target || typeof target.id !== "string" || !target.id) return null;

    // afterDeletion = the last appended event was a real DELETE: a tombstone
    // with the local row-delete mark (an undo's tombstone has none, H3.5) that
    // is neither itself neutralized nor a neutralizer (a tombstone-of-a-
    // tombstone, i.e. an undo-of-delete — its ref names a neutralized tombstone).
    // "Last appended" is this device's newest event (the highest own seq), not
    // the end of the canonical order: since P5.4 another device's event of the
    // same minute may sort after a local tombstone. Without an own event, the
    // end of the order.
    const lastAppended = lastOwnEvent(sorted) || sorted[sorted.length - 1];
    const lastRef =
      lastAppended && typeof lastAppended.ref === "string"
        ? lastAppended.ref.trim()
        : "";
    const neutralized = tomb.neutralized;
    const afterDeletion = !!(
      lastAppended &&
      lastAppended.t === "x" &&
      lastAppended.del === 1 &&
      typeof lastAppended.id === "string" &&
      lastAppended.id &&
      !neutralized.has(lastAppended.id) &&
      !neutralized.has(lastRef)
    );

    // Tombstone the entry's ROOT so undoing an edited entry removes the whole
    // logical entry (all its replacements), not just the visible replacement.
    return { type: "undo", id: helpers.eventRootId(target), event: target, afterDeletion };
  }

  // Appends the undo tombstone and saves (appendEvents). Returns the tombstone,
  // null when there is nothing to undo, or { status: "failed" } when the save
  // failed (the append is rolled back). `plan` is optional: undoLast passes the
  // target it already resolved for its confirm.
  function undoLastEvent(wallet, plan) {
    const target = plan || resolveUndoTarget(wallet);
    if (!target) return null;
    const tombstone = buildTombstoneEvent(wallet, target.id);
    if (!tombstone) return null;
    if (!appendEvents(wallet, [tombstone])) return { status: "failed" };
    return tombstone;
  }

  // The device's next seq; a wallet without a counter for the device starts
  // above its highest id.
  function deviceSeq(wallet, deviceKey) {
    if (!wallet.seq || typeof wallet.seq !== "object") wallet.seq = {};
    if (typeof wallet.seq[deviceKey] !== "number") {
      wallet.seq[deviceKey] = maxSeqForDevice(wallet, deviceKey) + 1;
    }
    return wallet.seq[deviceKey];
  }

  function nextEventId(wallet) {
    const deviceKey = getDeviceKey();
    const seq = deviceSeq(wallet, deviceKey);
    wallet.seq[deviceKey] = seq + 1;
    return formatCompactEventId(deviceKey, seq);
  }

  // An edit must be the later edit (helpers.compareEdits: the higher seq) than
  // every replacement of its entry this device has seen, a foreign one too:
  // lift the device counter above the highest seq of the chain (a Lamport
  // clock per entry). Seqs from EDIT_SEQ_LIMIT up (a migrated id, a crafted
  // import) do not count (editOrderOf).
  function liftSeqAboveEdits(wallet, rootId) {
    const deviceKey = getDeviceKey();
    let max = 0;
    for (const e of wallet.events || []) {
      if (!e || e.supersedes !== rootId) continue;
      const order = helpers.editOrderOf(e);
      if (order && order.seq > max) max = order.seq;
    }
    if (deviceSeq(wallet, deviceKey) <= max) wallet.seq[deviceKey] = max + 1;
  }

  // Canonical event factory — a fresh id + timestamp for a drink/pay/credit.
  // Shared so callers (wallet-actions, sync, UI) all mint identical shapes.
  // `opts.supersedes` (a root id) makes it an edit replacement of that entry.
  function newEvent(wallet, type, n, opts) {
    const supersedes =
      opts && typeof opts.supersedes === "string" && opts.supersedes ? opts.supersedes : "";
    if (supersedes) liftSeqAboveEdits(wallet, supersedes);
    const ev = {
      id: nextEventId(wallet),
      t: type,
      n: typeof n === "number" ? n : undefined,
      ts: Date.now(),
    };
    if (supersedes) ev.supersedes = supersedes;
    return ev;
  }

  // Append events and persist, rolling back the optimistic in-memory append when
  // the write fails (quota exceeded / disabled storage). Returns true on success,
  // false on failure. Snapshots the array (not just its length) because saveWallet
  // re-reads and union-merges the persisted snapshot on every write and may
  // legitimately replace wallet.events — so restoring the exact pre-append array
  // is the only correct rollback.
  function appendEvents(wallet, eventsArray) {
    if (!wallet || typeof wallet !== "object") return false;
    if (!Array.isArray(wallet.events)) wallet.events = [];
    const before = wallet.events.slice();
    for (const ev of eventsArray || []) {
      wallet.events.push(ev);
    }
    if (saveWallet(wallet)) return true;
    wallet.events = before;
    return false;
  }

  // Sanity ceiling for a single event's amount (defined once in wallet-helpers,
  // shared with the codec and the input paths); clamps poisoned/absurd values
  // (e.g. from a crafted legacy JSON import) at the storage boundary so they can't
  // corrupt the balance or, once re-encoded, overflow the varint writer.
  const MAX_EVENT_AMOUNT = helpers.MAX_EVENT_AMOUNT;

  // Pure: the canonical stored shape of one event, or null when it is unusable
  // (no string id / type). Returns the input itself when it is already
  // canonical, otherwise a normalized shallow copy — the input is never
  // mutated. loadWallet, saveWallet (both sides of the cross-tab compare) and
  // the import all go through this one function: if they disagreed, saveWallet
  // would mistake the difference for a two-tab id collision and re-mint a
  // duplicate on every open.
  const MAX_TS = 8.64e15;

  function normalizeEvent(ev) {
    if (!ev || typeof ev !== "object") return null;
    if (typeof ev.id !== "string" || !ev.id) return null;
    if (typeof ev.t !== "string" || !ev.t) return null;

    let out = ev;
    const patch = (key, value) => {
      if (out === ev) out = Object.assign({}, ev);
      if (value === undefined) delete out[key];
      else out[key] = value;
    };

    // The largest valid Date (8.64e15 ms): a ts above it is as corrupt as a
    // negative one and made the codec's varint writer throw too (H2.3).
    const validTs = (v) => Number.isFinite(v) && v >= 0 && v <= MAX_TS;
    if (typeof ev.ts !== "number" || !validTs(ev.ts)) {
      const parsedTs =
        typeof ev.ts === "string" && ev.ts.trim() !== "" ? Number(ev.ts) : NaN;
      // Keep the event instead of dropping it on a corrupt ts — dropping
      // silently loses a real drink/pay, and the loss is then persisted on the
      // next save. ts=0 (epoch) sorts it first, matching the summary normalizer.
      // A NEGATIVE ts is also clamped to 0: it is a finite number so it would
      // otherwise slip through unnormalized and later make the export codec's
      // unsigned varint writer throw (bricking every QR/link export).
      patch("ts", validTs(parsedTs) ? parsedTs : 0);
    }

    // The local row-delete mark (H3.5) exists only on a tombstone.
    if (ev.del !== undefined && !(ev.t === "x" && ev.del === 1)) patch("del", undefined);

    if (ev.t === "p") {
      if (ev.n !== undefined) patch("n", undefined);
    } else if (ev.t === "d" || ev.t === "s" || ev.t === "g") {
      let rawN = 1;
      if (typeof ev.n === "number" && Number.isFinite(ev.n)) {
        rawN = Math.round(ev.n);
      } else if (typeof ev.n === "string" && ev.n.trim() !== "") {
        const parsedN = parseInt(ev.n, 10);
        if (Number.isFinite(parsedN)) rawN = parsedN;
      }
      const n = rawN > 0 ? Math.min(rawN, MAX_EVENT_AMOUNT) : 1;
      if (n !== ev.n) patch("n", n);
    }
    return out;
  }

  function normalizeEvents(list) {
    const out = [];
    for (const ev of Array.isArray(list) ? list : []) {
      const norm = normalizeEvent(ev);
      if (norm) out.push(norm);
    }
    return out;
  }

  // M1: a v1 wallet (v < 2 or any non-compact event id) is migrated silently
  // when it is read — no dialog. Returns the migrated { v, events } as fresh
  // copies (the input is never touched, a failed migration changes nothing),
  // or null when nothing needs migrating or migration.js is missing.
  // migration.js loads before this file on every page that opens wallets;
  // its ids are deterministic (hash53 of the legacy id), so two tabs or two
  // devices migrate the same data to the same ids.
  function migratedV1Copy(wallet) {
    const needs = window.dbWalletNeedsMigration;
    const migrate = window.dbWalletMigrateV1toV2;
    if (typeof needs !== "function" || typeof migrate !== "function") return null;
    try {
      if (!needs(wallet)) return null;
      const copy = {
        v: wallet.v,
        events: wallet.events.map((e) => Object.assign({}, e)),
      };
      migrate(copy);
      return copy;
    } catch (e) {
      console.warn("db-wallet: v1 -> v2 migration failed", e);
      return null;
    }
  }

  // The events of a stored record as loadWallet reads them: canonical and,
  // for a v1 record, migrated. saveWallet compares against these, so a
  // record still in v1 form (not yet saved since the update, or written by a
  // tab of the previous release) matches the migrated wallet by id, and its
  // legacy tombstone refs / edit links follow the migrated ids.
  function storedEventsOf(record) {
    const events = normalizeEvents(record && record.events);
    const migrated = migratedV1Copy({ v: record && record.v, events });
    return migrated ? migrated.events : events;
  }

  // Wallets whose walletId loadWallet just minted (nothing stored yet, or a
  // legacy record without one) → the event ids they were loaded with. Kept
  // off the object so it never persists. Two tabs loading such a wallet mint
  // different walletIds; the first save wins and the other adopts it in
  // saveWallet instead of tripping the stale-tab guard (P1.9) — but only
  // while the stored log still holds every event it was loaded with
  // (append-only: a normal save never drops events, a reset/re-create does).
  // Cleared by the first successful save.
  const unsavedWalletIds = new WeakMap();

  function loadWallet(userId, parsedOverride) {
    const rawUserId = typeof userId === "string" ? userId.trim() : "";
    if (!isValidUserId(rawUserId)) return null;
    userId = rawUserId;
    const hasParsedOverride =
      parsedOverride && typeof parsedOverride === "object";
    const raw = hasParsedOverride
      ? null
      : safeLocalStorageGetItem(STORAGE_PREFIX + userId);
    if (!raw && !hasParsedOverride) {
      const fresh = {
        userId,
        walletId: randomWalletId(),
        v: 2,
        seq: {},
        events: [],
        actionCodes: [],
        devices: [],
      };
      unsavedWalletIds.set(fresh, []);
      return fresh;
    }
    // A stored value that is no wallet object ("5", "true", an array) counts
    // like unreadable JSON: an empty wallet. A number made the code below
    // throw, and an array lost every booking in JSON.stringify (H6.1).
    const parsed = hasParsedOverride ? parsedOverride : safeParse(raw);
    const obj = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    if (!Array.isArray(obj.events)) obj.events = [];
    if (!Array.isArray(obj.actionCodes)) obj.actionCodes = [];
    if (!Array.isArray(obj.devices)) obj.devices = [];
    const mintedWalletId = !obj.walletId;
    if (mintedWalletId) obj.walletId = randomWalletId();
    if (!obj.seq || typeof obj.seq !== "object") obj.seq = {};
    obj.userId = userId;
    obj.events = normalizeEvents(obj.events);
    // M1: migrate in memory only. Reading never writes (the start page
    // lists every wallet through here; a failed write there would only
    // raise the storage banner); the next save stores the migrated wallet —
    // wallet.html saves right after its boot. Until then the stored v1
    // record stays as it was, so a full storage loses nothing.
    const migrated = migratedV1Copy(obj);
    if (migrated) {
      obj.events = migrated.events;
      obj.v = migrated.v;
    }
    // After the migration: saveWallet checks these ids against a record
    // another tab may have saved (migrated) meanwhile.
    if (mintedWalletId) {
      unsavedWalletIds.set(
        obj,
        obj.events.map((e) => e.id),
      );
    }
    if (obj.syncPeers !== undefined) obj.syncPeers = normalizeSyncPeers(obj.syncPeers);
    const storedV =
      typeof obj.v === "number" && Number.isFinite(obj.v) ? obj.v : 1;
    const allCompact = obj.events.every((e) => {
      const id = e && typeof e.id === "string" ? e.id : "";
      return !!parseCompactEventId(id);
    });
    if (allCompact) {
      obj.v = storedV < 2 ? 2 : storedV;
    } else {
      obj.v = 1;
    }
    ensureWalletDevices(obj);
    return obj;
  }

  let hasShownStorageWriteError = false;
  let storageFailedActive = false;

  // Surface persistent storage failures (quota exceeded / disabled storage in
  // private mode) instead of going silent after the first alert: a persistent
  // banner, cleared on the next good write.
  // A banner already shown takes the newest failure's text: after "Speicher
  // voll" a reset in another tab needs "neu laden", not more space.
  function markStorageFailed(failed, message) {
    if (!failed && !storageFailedActive) return;
    storageFailedActive = !!failed;
    try {
      const msgApi = window.dbWalletMessages || null;
      if (msgApi) {
        if (failed) {
          msgApi.showGlobal(
            message ||
              "⚠️ Speichern fehlgeschlagen — neue Änderungen sind nicht gesichert (Speicher voll oder blockiert).",
            { id: "storage-error-banner", className: "action-codes-notice card card--flat" },
          );
        } else {
          msgApi.clearGlobal({ id: "storage-error-banner" });
        }
      }
    } catch (e) {
      // ignore — never let the failure indicator itself throw
    }
  }

  // Two events sharing an id are "the same booking" only when every other field
  // matches; a mismatch is a real cross-tab id collision (same seq, different
  // content) that must not be deduped away.
  function sameEventContent(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    return (
      a.t === b.t &&
      a.n === b.n &&
      a.ts === b.ts &&
      (a.ref || "") === (b.ref || "") &&
      (a.supersedes || "") === (b.supersedes || "") &&
      (a.oid || "") === (b.oid || "")
    );
  }

  // Union two lists of action codes by id: on a shared id the newer copy wins
  // (the higher `updatedAt`), a tie stays local (this tab's own edit, saved in
  // the millisecond of the copy it replaced). Used to reconcile with a
  // concurrent tab's persisted copy: a stale tab must neither drop a code the
  // other tab created nor bring back a key it rotated (H2.2) — the revoked QR
  // would book again.
  function unionCodesById(localArr, persistedArr) {
    const local = Array.isArray(localArr) ? localArr : [];
    const persisted = Array.isArray(persistedArr) ? persistedArr : [];
    if (!persisted.length) return local;
    const stamp = (c) => (c && typeof c.updatedAt === "number" ? c.updatedAt : 0);
    const byKey = new Map();
    for (const item of persisted) {
      const k = item && typeof item.id === "string" ? item.id : null;
      if (k) byKey.set(k, item);
    }
    for (const item of local) {
      const k = item && typeof item.id === "string" ? item.id : null;
      if (!k) continue;
      const other = byKey.get(k);
      if (!other || stamp(item) >= stamp(other)) byKey.set(k, item);
    }
    return Array.from(byKey.values());
  }

  // Field-wise reconcile of everything except events (handled by mergeEvents) so
  // saving from a stale in-memory wallet doesn't clobber a concurrent tab's
  // persisted action codes / devices / sync peers. Scalars stay local-wins.
  function reconcilePersistedFields(wallet, persisted) {
    const codesApi = window.dbWalletActionCodes || null;
    // Deletions first: union both sides' deletedActionCodes so a code deleted
    // here (or in another tab) is removed from the union below instead of being
    // resurrected from the stale side.
    if (
      codesApi &&
      typeof codesApi.mergeDeletedActionCodes === "function" &&
      (wallet.deletedActionCodes || persisted.deletedActionCodes)
    ) {
      wallet.deletedActionCodes = codesApi.mergeDeletedActionCodes(
        wallet.deletedActionCodes,
        persisted.deletedActionCodes,
      );
    }
    if (Array.isArray(persisted.actionCodes)) {
      wallet.actionCodes = unionCodesById(wallet.actionCodes, persisted.actionCodes);
    }
    if (Array.isArray(persisted.globalActionCodes)) {
      wallet.globalActionCodes = unionCodesById(
        wallet.globalActionCodes,
        persisted.globalActionCodes,
      );
    }
    // Devices like an import (mergeWalletDevices): both lists, and
    // ensureWalletDevices keeps per device the newer lastSeenAt with its symbol.
    if (Array.isArray(persisted.devices) && persisted.devices.length) {
      const local = Array.isArray(wallet.devices) ? wallet.devices : [];
      wallet.devices = local.concat(persisted.devices);
      ensureWalletDevices(wallet);
    }
    if (codesApi && typeof codesApi.applyDeletedActionCodes === "function") {
      codesApi.applyDeletedActionCodes(wallet);
    }
    const count = (list) => (Array.isArray(list) ? list.length : 0);
    const codesBefore = count(wallet.actionCodes) + count(wallet.globalActionCodes);
    const devicesBefore = count(wallet.devices);
    // Re-apply the caps after the union (max 10 codes, max 6 devices) — a union
    // of two capped lists can exceed them.
    if (codesApi && typeof codesApi.ensureWalletActionCodes === "function") {
      codesApi.ensureWalletActionCodes(wallet);
    }
    // Global codes: scope "global", no key. Also repairs codes stored by an
    // import before P1.3 (invented key, scope dropped).
    if (
      Array.isArray(wallet.globalActionCodes) &&
      codesApi &&
      typeof codesApi.normalizeGlobalActionCodes === "function"
    ) {
      wallet.globalActionCodes = codesApi.normalizeGlobalActionCodes(
        wallet.globalActionCodes,
      );
    }
    ensureWalletDevices(wallet);
    const trimmed = {
      codes: Math.max(0, codesBefore - count(wallet.actionCodes) - count(wallet.globalActionCodes)),
      devices: Math.max(0, devicesBefore - count(wallet.devices)),
    };
    // syncPeers is a map keyed by peer key — union keys, local wins.
    if (
      persisted.syncPeers &&
      typeof persisted.syncPeers === "object" &&
      !Array.isArray(persisted.syncPeers)
    ) {
      const merged = normalizeSyncPeers(persisted.syncPeers);
      const localPeers = normalizeSyncPeers(wallet.syncPeers);
      for (const k of Object.keys(localPeers)) merged[k] = localPeers[k];
      wallet.syncPeers = merged;
    }
    return trimmed;
  }

  // syncPeers is a map keyed by peer key, and peer keys come from imported data
  // (remote deviceId / walletId). Keep it a null-prototype object with only
  // object-valued entries and never a prototype-chain name as key, so a
  // crafted "__proto__"/"constructor"/"prototype" peer can't reach
  // Object.prototype through a plain {} parsed back from storage.
  const FORBIDDEN_MAP_KEYS = new Set(["__proto__", "constructor", "prototype"]);

  function isForbiddenMapKey(key) {
    return typeof key !== "string" || !key || FORBIDDEN_MAP_KEYS.has(key);
  }

  function normalizeSyncPeers(raw) {
    const out = Object.create(null);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    for (const k of Object.keys(raw)) {
      if (isForbiddenMapKey(k)) continue;
      const peer = raw[k];
      if (!peer || typeof peer !== "object" || Array.isArray(peer)) continue;
      out[k] = peer;
    }
    return out;
  }

  const WALLET_REPLACED_MESSAGE =
    "Dieses Wallet wurde in einem anderen Tab zurückgesetzt oder ersetzt. Bitte Seite neu laden — diese Änderung wurde nicht gespeichert.";
  let hasShownWalletReplacedError = false;

  // Why the last saveWallet call refused: "reserved" (userId collides with an
  // internal key), "replaced" (walletId changed in another tab, P1.9),
  // "removed" (deleted in another tab, H3.7), "quota"
  // (the write itself failed), or null after a successful save. Callers that
  // report the failure themselves (import) pick their message by it.
  let lastSaveError = null;

  function getLastSaveError() {
    return lastSaveError;
  }

  // Wallets this page saw deleted in another tab (H3.7). While the record
  // stays gone, a save of such a wallet is refused: the stale page would
  // re-create it empty under a new walletId. A wallet created anew elsewhere
  // has another walletId, so the stale-tab guard (P1.9) takes over then.
  const removedElsewhere = new Set();

  function markRemovedElsewhere(userId) {
    if (typeof userId === "string" && userId) removedElsewhere.add(userId);
  }

  function notifyWalletRemoved(userId) {
    helpers.notify(
      `Das Wallet „${userId}“ wurde in einem anderen Tab gelöscht — nichts gespeichert.`,
      { kind: "error" },
    );
  }

  // P1.9 in the status line: the stale tab can only reload, so offer that.
  function notifyWalletReplaced() {
    helpers.notify(WALLET_REPLACED_MESSAGE, {
      kind: "error",
      sticky: true,
      action: { label: "Neu laden", run: () => window.location.reload() },
    });
  }

  // O3.3: the reconcile with another tab's copy re-applies the caps (10 codes
  // per list, 6 devices); what that drops is reported once per save.
  function trimNotice(trimmed) {
    const parts = [];
    if (trimmed.codes > 0) {
      parts.push(`${trimmed.codes} Action Code${trimmed.codes === 1 ? "" : "s"} (höchstens 10 je Liste)`);
    }
    if (trimmed.devices > 0) {
      parts.push(`${trimmed.devices} ${trimmed.devices === 1 ? "Gerät" : "Geräte"} (höchstens 6)`);
    }
    return parts.length
      ? `Abgleich mit einem anderen Tab: ${parts.join(" und ")} über der Obergrenze entfernt, die ältesten zuerst.`
      : "";
  }

  // opts.quiet: skip the generic one-time alert on failure (the banner is
  // still shown). For callers that report the failure themselves, e.g.
  // the import, which must not claim success after a failed save.
  // opts.allowWalletIdChange: this save intentionally replaces the stored
  // wallet with a different walletId (reset). Without it, a save whose
  // walletId differs from the persisted one (both non-empty) is refused:
  // the in-memory copy is a stale tab of a wallet that was reset/re-created
  // elsewhere, and merging would resurrect the old events into the new wallet.
  function saveWallet(wallet, opts) {
    if (!wallet || !wallet.userId) return false;
    lastSaveError = null;
    const quiet = !!(opts && opts.quiet);
    const allowWalletIdChange = !!(opts && opts.allowWalletIdChange);

    const storageKey = STORAGE_PREFIX + wallet.userId;
    if (isReservedStorageKey(storageKey)) {
      lastSaveError = "reserved";
      markStorageFailed(
        true,
        "⚠️ Ungültige Nutzer-ID (kollidiert mit internen Storage-Keys). Speichern verweigert.",
      );
      if (!quiet && !hasShownStorageWriteError) {
        hasShownStorageWriteError = true;
        helpers.notify(
          "Ungültige Nutzer-ID (kollidiert mit internen Storage-Keys). Speichern verweigert.",
          { kind: "error" },
        );
      }
      return false;
    }

    if (removedElsewhere.has(wallet.userId) && !safeLocalStorageGetItem(storageKey)) {
      lastSaveError = "removed";
      if (!quiet) notifyWalletRemoved(wallet.userId);
      return false;
    }

    // Persist only canonical events (same normalizer as loadWallet), so the
    // stored log and every later in-memory copy agree field for field.
    if (Array.isArray(wallet.events)) {
      wallet.events = normalizeEvents(wallet.events);
    }

    // Cross-tab reconciliation: another tab of the same wallet may have appended
    // events since we loaded. Re-read the persisted snapshot and union-merge it
    // into the in-memory wallet before writing — the append-only + dedup-by-id
    // model makes this a safe merge with no conflict logic, and it prevents
    // last-write-wins from silently clobbering a concurrent tab's bookings.
    const persistedRaw = safeLocalStorageGetItem(storageKey);
    const persisted = persistedRaw ? safeParse(persistedRaw) : null;
    const persistedWalletId =
      persisted && typeof persisted === "object" && typeof persisted.walletId === "string"
        ? persisted.walletId
        : "";
    const localWalletId = typeof wallet.walletId === "string" ? wallet.walletId : "";
    let walletIdChanged =
      !!persistedWalletId && !!localWalletId && persistedWalletId !== localWalletId;
    if (walletIdChanged && !allowWalletIdChange && canAdoptPersistedWalletId(wallet, persisted)) {
      // Our walletId was minted by loadWallet and never saved; another tab
      // saved the same wallet first. Join it and reconcile normally.
      wallet.walletId = persistedWalletId;
      walletIdChanged = false;
    }
    if (walletIdChanged && !allowWalletIdChange) {
      lastSaveError = "replaced";
      markStorageFailed(true, "⚠️ " + WALLET_REPLACED_MESSAGE);
      if (!quiet && !hasShownWalletReplacedError) {
        hasShownWalletReplacedError = true;
        notifyWalletReplaced();
      }
      return false;
    }

    let reconciledTrim = null;
    try {
      // An intentional replacement (reset) overwrites without reconciling —
      // also over a legacy record that has no walletId at all.
      const replacing = allowWalletIdChange && persistedWalletId !== localWalletId;
      if (persisted && !walletIdChanged && !replacing) {
        const mergeApi = window.dbWalletImportV2 || null;
        if (
          persisted &&
          typeof persisted === "object" &&
          Array.isArray(persisted.events) &&
          Array.isArray(wallet.events) &&
          mergeApi &&
          typeof mergeApi.mergeEvents === "function"
        ) {
          // Two tabs of the same wallet share the deviceKey and the persisted seq,
          // so they can mint the SAME id for DIFFERENT bookings. mergeEvents dedups
          // by id and (seeding local ids first) would drop the persisted event —
          // permanently losing a real booking. Detect same-id/different-content
          // collisions and re-mint the LOCAL event to a fresh seq above the combined
          // max, rewriting any local references (tombstone ref / supersedes) to it.
          // The persisted event keeps the original id. Content-identical duplicates
          // fall through to normal dedup, so mergeEvents' import contract is intact.
          // Compare canonical shapes on both sides: a raw persisted event that
          // loadWallet would normalize (n > 1e9, string n, pay with n) must not
          // look like a collision with its own normalized in-memory copy. A
          // persisted v1 record is compared migrated, like loadWallet reads it.
          const persistedEvents = storedEventsOf(persisted);
          const persistedById = new Map();
          for (const e of persistedEvents) {
            if (e && typeof e.id === "string" && e.id) {
              persistedById.set(e.id, e);
            }
          }
          const nextSeqByDevice = new Map();
          const mintFreshId = (deviceKey) => {
            let next = nextSeqByDevice.get(deviceKey);
            if (next === undefined) {
              next =
                Math.max(
                  maxSeqForDevice(wallet, deviceKey),
                  maxSeqForDevice({ events: persistedEvents }, deviceKey),
                ) + 1;
            }
            nextSeqByDevice.set(deviceKey, next + 1);
            return formatCompactEventId(deviceKey, next);
          };
          // Only THIS device mints ids in its own seq space, so a real two-tab
          // collision is always on the local deviceKey. A clash on a foreign (or
          // legacy) id is not ours to re-mint — re-minting would allocate a seq
          // in another device's space; the persisted copy wins instead.
          const ownDeviceKey = getDeviceKey();
          const remap = new Map();
          for (let i = 0; i < wallet.events.length; i++) {
            const e = wallet.events[i];
            if (!e || typeof e.id !== "string" || !e.id) continue;
            const clash = persistedById.get(e.id);
            if (clash && !sameEventContent(e, clash)) {
              const parsed = parseCompactEventId(e.id);
              if (!parsed || parsed.deviceKey !== ownDeviceKey) {
                wallet.events[i] = clash;
                continue;
              }
              const freshId = mintFreshId(ownDeviceKey);
              remap.set(e.id, freshId);
              e.id = freshId;
            }
          }
          if (remap.size) {
            for (const e of wallet.events) {
              if (!e) continue;
              if (typeof e.ref === "string" && remap.has(e.ref)) {
                e.ref = remap.get(e.ref);
              }
              if (typeof e.supersedes === "string" && remap.has(e.supersedes)) {
                e.supersedes = remap.get(e.supersedes);
              }
            }
          }

          wallet.events = mergeApi.mergeEvents(wallet.events, persistedEvents);
          // Reconcile the local seq counter to the merged max so the next id
          // mint can't collide with an event just merged in from another tab.
          ensureDeviceSeq(wallet);
          // Reconcile the remaining fields too — otherwise a concurrent tab's
          // action codes / devices / sync peers get clobbered by our stale copy.
          reconciledTrim = reconcilePersistedFields(wallet, persisted);
        }
      }
    } catch (e) {
      // Never let reconciliation block a save — fall through to a plain write.
    }

    const json = JSON.stringify(wallet);

    // Hauptspeicherort
    if (!safeLocalStorageSetItem(storageKey, json)) {
      lastSaveError = "quota";
      markStorageFailed(true);
      if (!quiet && !hasShownStorageWriteError) {
        hasShownStorageWriteError = true;
        helpers.notify(
          "Konnte nicht speichern (Storage voll oder blockiert). Änderungen sind nicht gesichert.",
          { kind: "error" },
        );
      }
      return false;
    }

    // Registry aktualisieren
    const reg = loadRegistry();
    reg[wallet.userId] = {
      userId: wallet.userId,
      storageKey,
      lastUpdated: Date.now(),
    };
    saveRegistry(reg);

    unsavedWalletIds.delete(wallet);
    markStorageFailed(false);
    const notice = !quiet && reconciledTrim ? trimNotice(reconciledTrim) : "";
    if (notice) helpers.notify(notice);
    return true;
  }

  function canAdoptPersistedWalletId(wallet, persisted) {
    const loadedIds = unsavedWalletIds.get(wallet);
    if (!loadedIds) return false;
    if (!loadedIds.length) return true;
    if (!persisted || !Array.isArray(persisted.events)) return false;
    const stored = new Set();
    for (const e of storedEventsOf(persisted)) {
      if (e && typeof e.id === "string") stored.add(e.id);
    }
    return loadedIds.every((id) => stored.has(id));
  }

  // Calls visit(userId, record) for every stored wallet until it returns
  // true. The userId is the key's name — loadWallet opens the wallet under it
  // whatever the record's own userId field says; keys are unique, so no wallet
  // comes twice. Internal keys and non-wallet values are skipped.
  function eachStoredWallet(visit) {
    let len = 0;
    try {
      len =
        typeof localStorage !== "undefined" && localStorage
          ? localStorage.length
          : 0;
    } catch (e) {
      return;
    }
    for (let i = 0; i < len; i++) {
      let key = null;
      try {
        key = localStorage.key(i);
      } catch (e) {
        continue;
      }
      if (!key || !key.startsWith(STORAGE_PREFIX) || isReservedStorageKey(key)) continue;
      const userId = key.slice(STORAGE_PREFIX.length);
      if (!userId) continue;
      const raw = safeLocalStorageGetItem(key);
      const obj = raw ? safeParse(raw) : null;
      if (!obj || typeof obj !== "object" || !Array.isArray(obj.events)) continue;
      if (visit(userId, obj) === true) return;
    }
  }

  function getAllWallets() {
    // null-prototype: imported wallet userIds become bracket-assigned keys here,
    // so a "__proto__"/"constructor" userId must create an ordinary own property
    // rather than poison the prototype chain.
    const all = Object.create(null);
    eachStoredWallet((userId, obj) => {
      const loaded = loadWallet(userId, obj);
      if (loaded) all[userId] = loaded;
    });
    return all;
  }

  // The JSON backup (wallet.html "Als JSON herunterladen", the backup that
  // index.html offers before a delete). buildImportedWallet reads it back.
  function walletBackupData(wallet, theme) {
    const w = wallet && typeof wallet === "object" ? wallet : {};
    return {
      userId: w.userId,
      walletId: w.walletId,
      v: w.v,
      seq: w.seq,
      events: w.events,
      actionCodes: w.actionCodes,
      globalActionCodes: w.globalActionCodes,
      deletedActionCodes: w.deletedActionCodes,
      devices: w.devices,
      theme: theme || null,
    };
  }

  // "db-wallet-<user>-<YYYY-MM-DD>[-<tag>].json"
  function walletBackupFileName(userId, dateStr, tag) {
    const safe = helpers.safeFilePart(userId || "user");
    return `db-wallet-${safe}-${dateStr}${tag ? "-" + tag : ""}.json`;
  }

  function findUserIdByWalletId(walletId) {
    if (!walletId) return null;
    let found = null;
    eachStoredWallet((userId, obj) => {
      if (obj.walletId !== walletId) return false;
      found = userId;
      return true;
    });
    return found;
  }

  function walletIdForUserId(userId) {
    if (!userId) return null;
    const raw = safeLocalStorageGetItem(STORAGE_PREFIX + userId);
    if (!raw) return null;
    const obj = safeParse(raw);
    return obj && typeof obj.walletId === "string" ? obj.walletId : null;
  }

  window.dbWalletStorage = {
    isReservedStorageKey,
    ensureNonReservedUserId,
    getDeviceKey,
    ensureWalletDevices,
    getLocalDeviceSymbol,
    setLocalDeviceSymbol,
    touchLocalDevice,
    mergeWalletDevices,
    ensureDeviceSeq,
    buildTombstoneEvent,
    resolveUndoTarget,
    undoLastEvent,
    nextEventId,
    newEvent,
    appendEvents,
    normalizeEvent,
    normalizeSyncPeers,
    isForbiddenMapKey,
    loadWallet,
    saveWallet,
    getLastSaveError,
    markRemovedElsewhere,
    notifyWalletReplaced,
    getAllWallets,
    walletBackupData,
    walletBackupFileName,
    userIdExists,
    makeUniqueUserId,
    findUserIdByWalletId,
    walletIdForUserId,
  };
})();
