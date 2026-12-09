# db-wallet: Bughunt-Plan (Stand 2026-12-09, Basis `3a343e3`)

Dieser Plan ist zum Abarbeiten durch einen Agenten geschrieben. Er hält fest, was eine
Fehlersuche über die ganze App gefunden hat, und in welcher Reihenfolge es behoben
werden soll. An der App selbst wurde nichts geändert.

So entstand er: Sechs parallele Finder haben je einen Bereich vollständig gelesen
(Datenschicht, Codec und Import, Summary und Buchungslogik, Action Codes, Wallet-Seite,
Startseite und PWA) und jeden Verdacht in Node gegen die Originaldateien nachgestellt.
Danach wurden alle Nachstell-Skripte ein zweites Mal ausgeführt und die Zeilenangaben
am Code gegengeprüft. Die Skripte liegen in [`bughunt-repro/`](bughunt-repro/) und
laufen aus dem Repo heraus (`node docs/bughunt-repro/<bereich>/<skript>.js`).

## Kurzfassung

26 Befunde (28 gemeldet, 2 doppelt): 4 × S1, 13 × S2, 9 × S3. 25 sind nachgestellt,
einer ist am Code gelesen (H1.1, der Deploy-Workflow lässt sich von hier nicht
auslösen). Die Suite ist auf der Basis grün (385 Tests). Ein vorhandener Test schreibt
nur bei H4.2 heutiges Verhalten fest (den Betragsdeckel 1e9 für Action Codes).

Die vier S1:

- **H1.1** Der Pages-Deploy lässt sich vermutlich aus einem Fork-PR auslösen, dessen
  Branch `main` heißt. Dann liefe fremder Code auf der Origin mit Zugriff auf alle
  Wallets. Ein Einzeiler im Workflow schließt das, ohne App-Release.
- **H2.1** Edits mit einer Sequenz ab 2^40 schlagen jeden späteren Edit. Das trifft
  migrierte v1-Edits nach einem QR-/Link-Export: Zwei Geräte zeigen dauerhaft
  verschiedene Salden.
- **H2.2** Ein veralteter Tab macht eine Schlüsselrotation rückgängig. Der widerrufene
  Action-Code-QR bucht wieder.
- **H4.1** Nach dem Bearbeiten eines Codes auf Gerät A und dem Import auf B lehnt B
  den neuen QR ab, und der alte bucht dort mit den neuen Werten. Zwei dokumentierte
  Regeln widersprechen sich hier, das braucht eine Entscheidung (E8).

Drei Muster erklären die meisten übrigen Befunde:

1. **Wallet-Wechsel im selben Tab** (`switchToUser`) räumt die Seite nicht auf. Offenes
   Bearbeiten-Formular, Guthaben-Formular, Rückfrage und ein laufender Export gelten
   danach für das neue Wallet. Event-IDs sind Geräteschlüssel plus Zähler je Wallet,
   zwei Wallets auf einem Gerät teilen sich also dieselben Root-IDs (`devA.1`).
2. **Die Buchungslimits (E5)** gelten nur im Mengenfeld, im Guthaben-Formular und beim
   Bearbeiten, nicht für Action Codes und nicht für ungültige Eingaben im Mengenfeld.
3. **Der Abgleich in `saveWallet`** lässt bei Codes und Geräten immer die Kopie des
   speichernden Tabs gewinnen, auch wenn sie die ältere ist.

Der Aufwand ist klein: 20 Pakete unter einer Stunde, 3 mittlere (H4.1 bis H4.3, sie
brauchen Entscheidungen).

## Fortschritt

Beim Abarbeiten hier abhaken und pro Paket den Commit notieren. Dazu: `23e29f0`
(VERSION `db-wallet-v2-2026-12-09b`, der eine Bump für dieses Release), `684061d`
(TODO.md „With the next release“), `3eb8763` (E10/E11 im Plan).

- [x] H1.1 Pages-Deploy nur für Pushes auf `main` des eigenen Repos — `61baa6c`
- [x] H2.1 Sequenzen ab 2^40 einheitlich behandeln — `43a8ef4`
- [x] H2.2 Abgleich in `saveWallet`: die neuere Fassung gewinnt — `4ec4911`
- [x] H2.3 Obergrenze für `ts` — `11d7cf1`
- [x] H2.4 Abgeschnittener Codec-2-Link wird abgelehnt (E9) — `0d4a984`
- [x] H2.5 Service Worker löscht nur eigene Caches — `5df68f9`
- [x] H2.6 Reset übernimmt den Zähler aus dem gespeicherten Stand — `18fddd1`
- [x] H3.1 Wallet-Wechsel setzt die Seite zurück — `71b704d`
- [x] H3.2 Export verwirft einen überholten Aufbau — `734b748`
- [x] H3.3 `acg:`-Hash wird in jedem Zweig entfernt — `0bc04f0`
- [x] H3.4 Action-Code-Panel bei Speicherfehler — `9c9b462`
- [x] H3.5 Undo-Rückfrage nur nach einer echten Löschung — `b73570e`
- [x] H3.6 Bearbeiten von Datum und Menge prüft die Bezahlgrenze — `5b4a6b7`
- [x] H3.7 In einem anderen Tab gelöschtes Wallet — `7201077`
- [x] H4.1 Widerruf erreicht das Zweitgerät (E8) — `4d12d88`
- [x] H4.2 Limits für Action-Code-Buchungen (E10) — `0504c09`
- [x] H4.3 Löschliste: herausgefallene Codes bleiben gelöscht (E11) — `14e8ca0`
- [x] H5.1 Mengenfeld lehnt ungültige Eingaben ab — `eea36f4`
- [x] H5.2 Reservierte Namen fest abbilden — `8c6a002`
- [x] H5.3 Kein Sync-Partner aus dem eigenen Export — `5462c23`
- [x] H5.4 Raw-Ansicht nach Gerätewahl, Sync und Export — `e8543df`
- [x] H5.5 Import-Suffix normalisieren — `db9070b`
- [x] H5.6 Vollständig prozent-kodierter Link — `a61e826`
- [x] H6.1 Gespeicherter Wert, der kein Objekt ist — `b72b949`
- [x] H6.2 Hash-Wechsel während eines Imports — `c958145`

## Arbeitsregeln

Es gelten die Arbeitsregeln aus [`improvement-plan.md`](improvement-plan.md). Dazu:

- Jedes Paket beginnt mit einem roten Test in `tests/`. Vorlage ist das genannte
  Nachstell-Skript. Lässt sich ein Befund im Test nicht nachstellen, streichen statt
  reparieren.
- Phase 1 braucht kein App-Release. Phase 2 und Phase 3 sind je ein Release. Phase 4
  wartet auf die Entscheidungen. Phase 5 fährt beim nächsten Release mit, zusammen mit
  den zwei Punkten aus `TODO.md` § „With the next release“.
- Jedes Release erhöht die `VERSION` in `service-worker.js` einmal. Vor dem Push auf
  `main`: `node scripts/upgrade-check.js 5e81555` (`docs/upgrade-compat.md`).
- Ändert ein Paket eine dokumentierte Regel, ziehen `CLAUDE.md` (Gotchas) und README im
  selben Commit nach. Die betroffenen Pakete nennen das.

## Belegstufen und Schwere

- **nachgestellt**: in Node gegen die Originaldateien reproduziert, Skript in
  `docs/bughunt-repro/`, am 2026-12-09 zweimal ausgeführt.
- **gelesen**: am Code nachvollzogen, nicht ausgeführt.
- **S1**: Datenverlust, falscher Saldo, gebrochene Sicherheits- oder Widerrufszusage.
  **S2**: Ablauf kaputt oder irreführend. **S3**: Randfall.

Die Kürzel in Klammern (STO-1, COD-2, …) sind die Nummern aus den Finder-Berichten.

---

## Phase 1: Deploy absichern (kein App-Release)

### H1.1 Pages-Deploy nur für Pushes auf `main` des eigenen Repos

**Befund (S1, gelesen; SHELL-1).** `pages.yml:11-14` startet nach jedem abgeschlossenen
Lauf von `sw-version-guard` mit `branches: [main]`. Dieser Filter prüft den Namen des
Kopf-Branches des auslösenden Laufs, nicht das Event und nicht das Repo.
`sw-version.yml:7-8` läuft auch für jedes `pull_request`. Ein PR aus einem Fork, dessen
Branch `main` heißt (der Normalfall), erfüllt den Filter. Die Bedingung in `pages.yml:28`
prüft nur `conclusion == 'success'`, und `:39` checkt `workflow_run.head_sha` aus, also
den Fork-Commit. Der Guard wird grün, weil der Autor die VERSION selbst erhöhen kann.
Folge: ungemergter fremder Code wird auf der Pages-Origin veröffentlicht und liest dort
den `localStorage` aller Wallets. Es bremst nur, dass GitHub Läufe fremder Erstautoren
erst nach einer Freigabe startet. Wer den Guard-Lauf freigibt, löst den Deploy mit aus.
Nicht live geprüft.

**Umsetzung.** In `pages.yml` die Bedingung des Jobs auf
`github.event_name == 'workflow_dispatch' || (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_repository.full_name == github.repository)`
setzen. Zusätzlich in den Repo-Einstellungen auf GitHub prüfen, dass Fork-PR-Workflows
eine Freigabe brauchen (Settings → Actions → General).

**Abnahme.** Ein Test in `tests/p3-4-pwa.test.js` prüft per Regex, dass beide
Bedingungen in der `if:`-Zeile stehen. Ein Push auf `main` deployt weiter.

## Phase 2: Datenintegrität (ein Release)

### H2.1 Sequenzen ab 2^40 einheitlich behandeln

**Befund (S1 und S2, nachgestellt; COD-1, STO-2).** `compareEdits`
(`wallet-helpers.js:304-325`) lässt den Edit mit der höchsten Sequenz gewinnen, ohne
Obergrenze. `liftSeqAboveEdits` (`wallet-storage.js:379-388`) hebt den eigenen Zähler
aber bewusst nicht über `EDIT_SEQ_LIMIT` (2^40). Ein Edit mit einer Sequenz darüber ist
damit unschlagbar. Zwei Wege dorthin:

- *Migrierte v1-Edits.* Ihre Sequenz ist ein hash53. Lokal ordnet `editOrderOf` sie
  über das Feld `oid` unter alle neuen Edits ein. Der Binär-Codec überträgt `oid` nicht
  (`wallet-import-v2.js:792-1122`). Auf dem Zielgerät ist derselbe Edit deshalb ein
  normaler Edit mit Sequenz um 2^52 und gewinnt. Nachstellung
  `cod/oid-edit-divergence.js`: Gerät A zeigt Offen 1, Gerät B nach dem Import Offen 5,
  und ein eigener Edit auf B ändert nichts. Spätere Importe heilen das nicht, weil die
  Dedup bei gleicher ID die lokale Kopie behält.
- *Präparierter Import.* Ein Edit `devA.<2^41>` ist lokal nie mehr zu überschreiben
  (`cod/highseq-edit.js`). Ein eigenes Event mit Sequenz nahe 2^53 hebt über
  `maxSeqForDevice`/`ensureDeviceSeq` (`wallet-storage.js:234-262`) den Zähler so hoch,
  dass `seq + 1` gleich bleibt: Alle folgenden Buchungen bekommen dieselbe ID, werden
  bei jedem Laden migriert und teilen sich eine `oid`. Beim nächsten Abgleich kommen
  auf dem anderen Gerät 2 von 4 Getränken an (`sto/s1-maxseq.js`). Der dafür nötige
  Geräteschlüssel steht in jedem Export.

**Umsetzung.**
- `editOrderOf` gibt auch dann `null` zurück, wenn `seq >= EDIT_SEQ_LIMIT`. Damit gilt
  dieselbe Grenze wie in `liftSeqAboveEdits`, mit und ohne `oid`.
- `maxSeqForDevice` zählt nur Sequenzen unter `EDIT_SEQ_LIMIT`.
- Restfall benennen: Ein hash53 liegt mit Wahrscheinlichkeit 2^-13 unter 2^40, dann
  ordnen A (mit `oid`) und B (ohne) weiter verschieden. Im Paket entscheiden, ob das
  hingenommen wird.
- Mischbetrieb: Eine alte App ordnet solche Edits bis zum Update anders. In
  `docs/upgrade-compat.md` vermerken. Auf schon betroffenen Geräten ändert sich der
  Saldo nach dem Update einmal, auf den richtigen Wert.

**Erledigt (Abweichung vom Plan).** `editOrderOf` urteilt nur noch nach der ID und
liest `oid` gar nicht mehr: Sequenzen ab 2^40 ordnen unten, alles darunter nach der
Sequenz, auf jedem Gerät gleich. Damit ist auch der Restfall geschlossen (ein hash53
unter 2^40 ordnet auf A und B gleich, Test mit gesuchter Legacy-ID). Der Preis:
Ein solcher Edit ordnet jetzt nach seiner Sequenz statt unter allen neuen Edits, und
der nächste eigene Edit hebt den Zähler darüber (einmalig lange IDs). Zusätzlich
zählt `lastOwnEvent` (Undo-Rückfrage) keine Sequenz ab 2^40. Das echte v1-ID-Format
lässt sich im Repo nicht mehr nachlesen (die Historie beginnt mit dem Snapshot
`9c02447`, der schon v2 schreibt). Trägt das Präfix den Geräteschlüssel, sprang der
Zähler bisher beim ersten Laden auf die hash53-Sequenz, und ein migrierter
Löschvorgang galt als neuestes eigenes Event. Beides ist nachgestellt (Test „a v1 id
carrying this device's key“, „a migrated delete with this device's key“) und mit
dem Fix behoben, unabhängig vom echten Format.

**Abnahme.** `tests/p1-5-supersedes.test.js`: v1-Record mit Legacy-Edit laden, neu
bearbeiten, exportieren, auf `devB` importieren, beide Summaries gleich. Edit mit
Sequenz 2^41 importieren, lokaler Edit gewinnt. `tests/p1-1-normalize.test.js`: Import
von `devA.<2^53-1>`, zwei Buchungen, zwei verschiedene kompakte IDs, `v === 2`.

### H2.2 Abgleich in `saveWallet`: die neuere Fassung gewinnt

**Befund (S1, nachgestellt; STO-1).** `unionArrayByKey` (`wallet-storage.js:646-660`)
legt erst die gespeicherte, dann die lokale Kopie in die Map. Die lokale gewinnt immer.
Tab A bearbeitet einen Code (Schlüssel K1 → K2) und speichert. Der veraltete Tab B
bucht ein Getränk, sein `saveWallet` schreibt K1 zurück, und der widerrufene QR bucht
wieder (`sto/s6-key-rotation-revert.js`). Genauso setzt B das in A gewählte
Gerätesymbol zurück (`sto/s3-device-symbol.js`). Veraltet ist ein Tab, wenn er zwischen
dem Schreiben des anderen und seinem eigenen `storage`-Event bucht, oder wenn er aus
dem Back/Forward-Cache kommt: `wallet-ui.js:809` kennt nur `storage`, kein `pageshow`.

**Umsetzung.**
- Codes je ID nach höherem `updatedAt` vereinigen, bei Gleichstand gewinnt lokal.
- Geräte nicht per Map vereinigen, sondern beide Listen aneinanderhängen und
  `ensureWalletDevices` entscheiden lassen (`lastSeenAt`), wie `mergeWalletDevices`.
- `pageshow`-Handler in `wallet-ui.js`: bei `e.persisted` das Wallet neu laden.

**Erledigt.** Bei gleichem `updatedAt` gewinnt weiter die lokale Kopie: Ein Edit in
derselben Millisekunde wie die ersetzte Fassung lässt sich nicht über sie heben,
`normalizeActionCode` kappt jeden Zeitstempel beim Laden auf „jetzt“. Für einen
Menschen ist der Fall ausgeschlossen. Der `pageshow`-Test steht in
`tests/action-codes-panel-sync.test.js`.

**Abnahme.** `tests/core.test.js` neben „action code created in tab A survives a stale
save in tab B“: A rotiert, B bucht veraltet, gespeichert bleibt K2. Dasselbe für das
Gerätesymbol. Der vorhandene Zwei-Tab-Test bleibt grün.

### H2.3 Obergrenze für `ts`

**Befund (S2, nachgestellt; STO-3).** `normalizeEvent` (`wallet-storage.js:450-460`)
verwirft negative und nicht endliche `ts`, aber keine zu großen. Ein importiertes Event
mit `ts: 1e300` wird gespeichert, danach wirft jeder QR-/Link-Export „Invalid varint
value“ (`wallet-import-v2.js:186-190`), dauerhaft (`sto/s4-huge-ts.js`). Der Kommentar
an der Stelle nennt genau dieses Ziel.

**Umsetzung.** `ts > 8.64e15` (größtes gültiges Datum) wie ein negatives behandeln,
auch im String-Zweig.

**Abnahme.** `tests/p1-1-normalize.test.js`: Import mit `ts: 1e300`, danach läuft
`encodeImportV2Bytes` durch.

### H2.4 Abgeschnittener Codec-2-Link wird abgelehnt

**Befund (S2, nachgestellt; COD-2).** Die Prüfsumme `ck` wird nur geprüft, wenn der
Trailer da ist, und nur Codec 3 verlangt ihn (`wallet-import-v2.js:740-759`). Ein
Export ohne Löschungen ist Codec 2. Wird sein `i2u:`-Link an einer Blockgrenze gekürzt
(Messenger, Kopieren), importiert die App ihn mit „Getränkedaten importiert ✅“. Fehlt
dabei der Block `se`, zählt ein Edit als zweite Buchung: Offen 7 statt 5, und der
spätere Import des vollständigen Links heilt das nicht (`cod/truncate-se-permanent.js`).
Fehlt `dc`, bleibt ein gelöschter Code auf dem Zielgerät bestehen. 18 von 263
Präfixen eines Beispiel-Links werden angenommen (`cod/truncate-codec2.js`).

**Umsetzung.** Nach Entscheidung E9. Empfohlen: `ck` für jeden Payload verlangen. Ein
Export aus einer App von vor dem 2026-06-21 (`4c46261`, noch ohne `ck`) bekommt dann die
Meldung, neu zu exportieren. Der Encoder ändert sich nicht.

**Abnahme.** `tests/p2-3-import-errors.test.js`: Codec-2-Export mit Edit, vor dem
`se`-Block gekürzt, wird mit `code: "truncated"` abgelehnt, nichts gespeichert.

### H2.5 Service Worker löscht nur eigene Caches

**Befund (S2, nachgestellt; SHELL-2).** `service-worker.js:80-86` löscht beim Aktivieren
jeden Cache außer `VERSION`. Die Origin `bmmmm.github.io` teilen sich alle
Pages-Projekte des Accounts. Jedes db-wallet-Update löscht also die Offline-Caches der
anderen (`shell/sw-foreign-caches.js`). Für `localStorage` ist dieselbe Rücksicht schon
eingebaut.

**Umsetzung.** `keys.filter((k) => k.startsWith("db-wallet-") && k !== VERSION)`.

**Abnahme.** `tests/p3-4-pwa.test.js`: Ein vorher angelegter Cache `other-app-v1`
überlebt `activate`, `db-wallet-v2-old` wird gelöscht.

### H2.6 Reset übernimmt den Zähler aus dem gespeicherten Stand

**Befund (S3, nachgestellt; STO-4).** `doReset` (`wallet-actions.js:291-315`) ruft
`ensureDeviceSeq` nur auf der Kopie im Tab auf. Hat ein zweiter Tab inzwischen
`devA.3..5` gebucht, vergibt das zurückgesetzte Wallet `devA.3` neu
(`sto/s2-reset-seq.js`). Das verletzt die Zusage „an event id is never re-issued“. Ein
Pfad, der daraus falsche Daten macht, wurde nicht gefunden.

**Umsetzung.** Vor dem Kopieren von `seq` das Maximum der gespeicherten Events
einbeziehen.

**Abnahme.** `tests/p1-6-reset.test.js`: zwei Tabs, B bucht, A setzt zurück, die erste
ID danach liegt über allen gespeicherten.

## Phase 3: Wallet-Wechsel und Abläufe (ein Release)

### H3.1 Wallet-Wechsel setzt die Seite zurück

**Befund (S2, nachgestellt; UI-2, UI-3, SUM-3, UI-4).** `switchToUser`
(`wallet-ui.js:546-573`) lädt das neue Wallet, lässt aber offen, was für das alte
geöffnet war:

- Das Bearbeiten-Formular hängt nur an der Root-ID (`wallet-history-ui.js:17`,
  `:262-268`). Nach dem Wechsel von max zu anna steht es mit max' Eingabe auf annas
  gleichnamigem Eintrag, „Speichern“ ändert annas Buchung (`ui/edit-carry.js`).
- Die Rückfrage „Wirklich 25 Getränke buchen?“ bleibt offen und nennt kein Wallet.
  `bookDrink` (`wallet-actions.js:131-153`) prüft nach der Antwort als einzige Aktion
  nicht, ob noch dasselbe Wallet offen ist: anna bekommt 25 Getränke
  (`ui/confirm-switch.js`, `sum/book-switch.js`).
- Bezahloptionen und Guthaben-Formular bleiben offen und gefüllt, Absenden bucht +50
  auf anna, die Menge 5 bleibt stehen (`ui/pay-carry.js`, S3).

**Umsetzung.**
- `bookDrink` hält `ctx.getUserId()` vor der Rückfrage fest und meldet bei Abweichung
  „Inzwischen ist ein anderes Wallet offen — nichts geändert.“, wie `resetWallet`.
- `switchToUser` ruft zusätzlich: ein neues `dbWalletHistoryUI.reset()` (`editState`,
  `pendingFocus`, `listLimit`), `resetPayUi()`, `resetAmount()` und verwirft eine offene
  Rückfrage (kleiner Helfer `helpers.cancelConfirm()`).
- Nicht in `handleWalletReloaded`: Das nutzt auch das `storage`-Event, dort sollen
  Formulare offen bleiben.

**Erledigt.** Abweichung: Dass ein abgeschicktes, aber nach dem Wechsel verstecktes
Guthaben-Formular bucht, prüft der Test nicht. Ein Nutzer kann ein verstecktes
Formular nicht absenden; der Test prüft, dass es zu ist und die Eingabe weg.

**Abnahme.** `tests/p4-4-history-rows.test.js`: Formular auf max öffnen, Hash auf anna,
kein Formular in annas Zeilen. `tests/p4-3-forms.test.js`: Rückfrage offen, Wechsel,
„Buchen“ ändert anna nicht; Guthaben-Formular ist nach dem Wechsel zu, Menge ist 1.

### H3.2 Export verwirft einen überholten Aufbau

**Befund (S2, nachgestellt; UI-1).** `showQrExport` (`wallet-export-ui.js:286-299`)
wartet auf gzip und die QR-Bibliothek. `clear()` (`:138-142`) löscht nur, was schon
gezeichnet ist. Bucht man währenddessen, zeigt der QR den Stand ohne die Buchung.
Wechselt man das Wallet, steht auf annas Seite der QR von max' Wallet, und der
PNG-Download speichert ihn unter annas Namen (`ui/export-race.js`). Der QR ist ein
Bearer-Credential.

**Umsetzung.** Zähler `exportGen`, den `clear()` und jeder neue `showQrExport` erhöhen.
Nach `await buildQrUrl()`, nach `loadQrLibrary` und vor `showCompactLinkInstead`
abbrechen, wenn er sich geändert hat.

**Abnahme.** `tests/p3-6-export-share.test.js`: QR anfordern, sofort buchen, `waitFor`:
`qr-url` ist leer oder enthält die neue Buchung. Dasselbe mit Hash-Wechsel.

### H3.3 `acg:`-Hash wird in jedem Zweig entfernt

**Befund (S2, nachgestellt; ACT-5).** Ein zweiter Tap auf denselben `acg:`-Link binnen
750 ms landet im Duplikat-Zweig (`wallet-ui.js:577-580`), der ohne Meldung zurückkehrt
und den Hash stehen lässt. Danach löst derselbe Link kein `hashchange` mehr aus, er ist
tot, und ein Reload fragt den Code erneut ab. Der Zweig für gescheitertes Speichern
(`:623-633`) lässt den Hash ebenfalls stehen (`act/r1-acg-stuck-hash.js`).

**Umsetzung.** In beiden Zweigen `replaceHashSilently(userId)`. Das Duplikat bekommt
eine kurze Meldung.

**Abnahme.** `tests/acg-feedback.test.js`: Hash zweimal setzen, danach ist er der
Wallet-Name. Dasselbe mit `quota`.

### H3.4 Action-Code-Panel bei Speicherfehler

**Befund (S2, nachgestellt; ACT-3).** `commit` (`action-codes-ui.js:56-61`) kennt das
Ergebnis des Speicherns nicht, `persistWallet` (`wallet-ui.js:368-370`) gibt nichts
zurück. Scheitert das Speichern bei einer Umwandlung lokal ↔ global, deutet die Prüfung
in `:304` das als „in einem anderen Tab gelöscht“ und überschreibt die echte Meldung,
auch den Reset-Hinweis mit „Neu laden“. In jedem Fall schließt das Formular, die
Eingabe ist weg (`act/r3-panel-quota.js`).

**Umsetzung.** `persistWallet` und `commit` reichen das Ergebnis von `saveWallet`
durch. Bei einem Fehler bleibt das Formular offen. Die Meldung „gelöscht“ kommt nur,
wenn gespeichert wurde und der Code trotzdem fehlt.

**Abnahme.** `tests/action-codes-panel-sync.test.js`: Umwandlung mit `storage.quota`,
der Status nennt den Speicherfehler, das Formular ist noch da.

### H3.5 Undo-Rückfrage nur nach einer echten Löschung

**Befund (S2, nachgestellt; SUM-1).** `resolveUndoTarget` (`wallet-storage.js:303-337`)
setzt `afterDeletion`, wenn das neueste eigene Event ein Tombstone ist. Ein Tombstone
aus „Rückgängig“ sieht genauso aus wie einer aus dem Löschen einer Zeile. Drei
Getränke buchen und zweimal „Rückgängig“: Ab dem zweiten Mal fragt die App „Die letzte
Aktion war eine Löschung …“, obwohl nichts gelöscht wurde (`sum/undo-confirm.js`).

**Umsetzung.** Den Unterschied festhalten, ohne den Codec zu ändern. Empfohlen: ein
nur lokales Feld am Tombstone der Zeilen-Löschung, das `normalizeEvent` behält und der
Export nicht schreibt. Es übersteht ein Neuladen, anders als ein Merkzeichen im Tab.
Die Erwartung aus `tests/p5-4-canonical-order.test.js:176` bleibt.

**Abnahme.** `tests/c1-core-fixes.test.js`: drei `bookDrink`, zweimal `undoLast`, keine
Rückfrage. Gegenprobe: `deleteEntry`, dann `undoLast`, genau eine Rückfrage.

**Erledigt.** Das Merkzeichen heißt `del: 1`; `normalizeEvent` behält es nur an einem
Tombstone. Löschungen von vor dem Update tragen es nicht (`docs/upgrade-compat.md`).

### H3.6 Bearbeiten von Datum und Menge prüft die Bezahlgrenze

**Befund (S2, nachgestellt, seltene Vorbedingung; SUM-2).** `editEntry` prüft das
Verschieben über eine Bezahlung mit der alten Menge (`wallet-actions.js:447-471`) und
liest die neue Menge erst danach (`:473-492`). Wer Datum und Menge in einem Schritt
ändert, schiebt Getränke unbemerkt unter eine Bezahlung, die in zwei Schritten
abgelehnt wird. Voraussetzung ist eine Bezahlung, die nichts beglichen hat
(`sum/edit-cross-pay.js`).

**Umsetzung.** Die Menge vor der Probe lesen und prüfen. Dann zwei Varianten mit der
neuen Menge vergleichen: Ersatz am alten gegen Ersatz am neuen Zeitpunkt.

**Abnahme.** `tests/p4-4-history-rows.test.js`: Das Szenario aus dem Skript liefert
`false` und den Hinweis „über eine Bezahlung hinweg“.

### H3.7 In einem anderen Tab gelöschtes Wallet

**Befund (S3, nachgestellt; UI-5).** Der `storage`-Listener (`wallet-ui.js:809-816`)
unterscheidet nicht zwischen geändert und entfernt. Löscht Tab B das Wallet, zeigt
Tab A kommentarlos 0/0/0, und die nächste Buchung legt es mit neuer `walletId` wieder
an (`ui/deleted-elsewhere.js`). Alte Daten gehen dabei nicht verloren.

**Umsetzung.** Bei `e.newValue == null` in den No-Wallet-Zustand wechseln, mit dem
Hinweis, dass das Wallet in einem anderen Tab gelöscht wurde. Im selben Paket prüfen:
Die Startseite hat keinen `storage`-Listener, eine veraltete Liste plus „Öffnen“ legt
ein gelöschtes Wallet vermutlich leer neu an (nur gelesen).

**Abnahme.** Neuer Test auf der Wallet-Seite: `removeItem` plus `storage`-Event mit
`newValue: null`, Hinweis sichtbar, `btn-drink` speichert nichts.

**Erledigt.** `tests/h3-7-deleted-elsewhere.test.js` (auch `pageshow` aus dem bfcache und
ein Link danach, der die Seite neu lädt). Die Startseite war bestätigt: ohne
`storage`-Listener blieb die Karte stehen, und ihr „Öffnen“ legte das Wallet leer neu an.
Jetzt folgt die Liste den `storage`-Events, und „Öffnen“ prüft, ob es das Wallet noch gibt
(`tests/p4-5-start-page.test.js`). Rest: Ein Wallet, dessen erstes Speichern beim Booten
schon scheiterte, gilt nach einer Rückkehr aus dem bfcache als gelöscht.

## Phase 4: Action Codes, Widerruf und Limits (nach Entscheidung)

### H4.1 Widerruf erreicht das Zweitgerät

**Befund (S1, nachgestellt; ACT-1).** Bearbeiten rotiert den Schlüssel
(`action-codes.js:146-169`). Der Import übernimmt von einem neueren Code Label, Betrag
und Typ, aber nie den Schlüssel (`:396-406`, so dokumentiert). A ändert „Zehner“ von
Guthaben 10 auf Trinken 50 und exportiert, B importiert: B lehnt den neuen QR ab
(„wurde erneuert“), und der alte, auf A widerrufene QR bucht auf B 50 Getränke
(`act/r4-edit-sync.js`). Die Regeln „ein Import ändert nie den lokalen Key“ und
„Widerruf = Bearbeiten“ vertragen sich nicht. Für das Löschen wurde dieselbe Lücke mit
E4 geschlossen.

**Umsetzung.** Nach Entscheidung E8. Empfohlen: Ist der fremde Code neuer, übernimmt
der Import auch den Schlüssel. Ein Import bringt ohnehin Events, neue Codes samt
Schlüssel und Löschungen mit. Der Codec trägt den Schlüssel schon im `ac`-Block, das
Format ändert sich nicht. README und den Gotcha „Action codes never expire“ anpassen.

**Abnahme.** Neuer Test mit zwei Envs nach dem Skript: Nach Edit auf A und Import auf
B bucht der alte Schlüssel auf B nichts, der neue bucht.

### H4.2 Limits für Action-Code-Buchungen

**Befund (S2, nachgestellt; ACT-4).** E5 begrenzt eine Buchung auf 99 Getränke
(Rückfrage ab 20) und 999 Guthaben. Die Code-Formulare (`action-codes-ui.js:145-148`,
`:190-201`) und `bookActionCode` (`wallet-import-v2.js:1650-1694`) prüfen das nicht:
Ein lokaler Code „Trinken 500“ lässt sich anlegen, jeder Scan bucht 500 ohne
Rückfrage, ein Guthaben-Code 5000. Ein `acg:` mit 100 Getränken bucht 100
(`action-codes.js:38`, `act/r2-limits.js`). Ein Tippfehler im Formular reicht dafür.
Nebenbefund: `"1e9"` im Formular wird still zu 1.

**Umsetzung (E10).** Eine Regel für alle Limits: Ein Action Code bucht nie mehr, als
eine Buchung von Hand erlaubt (`LIMITS`: 99 Getränke, 999 Guthaben). Gespeichertes
bleibt unangetastet.

1. Anlegen und Bearbeiten (Formulare, `createActionCode`/`editActionCode`): Trinken 1
   bis 99, Guthaben 1 bis 999. Alles andere wird mit einer Meldung abgelehnt, nichts
   still korrigiert (heute wird aus „1e9“ eine 1). Ab 20 Getränken fragt das Formular
   einmal nach (`drinkConfirmFrom`, gemeinsamer Dialog), nur bei Typ Trinken.
2. Einlösen (`bookActionCode`): Ein gespeicherter Code über dem Limit bucht nichts und
   meldet, dass er bearbeitet werden muss. Keine Rückfrage beim Scannen.
3. Globale Codes: Trinken bis 99 statt 100 (`globalPayloadAction({t:"d", n:100})` →
   `null`, das Formular lehnt 100 ab). Guthaben bleibt bei höchstens 100.
4. Nichts rückwirkend: kein Kürzen, kein Löschen in `normalizeActionCodes`, im Abgleich
   oder im Import. Ein gespeicherter oder importierter Code über dem Limit bleibt, wie
   er ist. Events bleiben bis `MAX_EVENT_AMOUNT` gültig. Abweichend vom ersten
   Vorschlag bleiben der Deckel 1e9 in `normalizeAmount` und
   `tests/p1-1-normalize.test.js:106-109` bestehen; die Prüfung sitzt an den Eingaben.

Die Limits bekommen eine Quelle, die vor `action-codes.js` lädt.

**Abnahme.** `createActionCode`/`editActionCode` mit Trinken 500 oder „1e9“ wird
abgelehnt, das Formular fragt ab 20 Getränken nach, `bookActionCode` auf einem
gespeicherten Code mit 500 bucht nichts und nennt das Bearbeiten,
`globalPayloadAction({t:"d", n:100})` liefert `null`, ein importierter Code mit 500
bleibt gespeichert.

### H4.3 Löschliste: herausgefallene Codes bleiben gelöscht

**Befund (S2, nachgestellt, selten; ACT-2).** Die Löschliste hält die jüngsten 50
Einträge (`action-codes.js:292`, dokumentiert). Nach 50 weiteren Löschungen oder
Umwandlungen ist ein alter Eintrag verdrängt. Der Import einer alten Kopie bringt den
Code dann samt Schlüssel zurück, und der gedruckte QR bucht wieder
(`act/r6-deleted-cap.js`).

**Umsetzung (E11): lokal alles merken, nur im QR kürzen.** Das Wasserzeichen entfällt:
Es hätte auch einen echten Code ausgesperrt, den ein anderes Gerät vor dem Zeitpunkt
angelegt und nie synchronisiert hat. Stattdessen gilt die Grenze von 50 nur noch für
den `dc`-Block des Codecs (die 50 neuesten, Format unverändert). Lokal
(`wallet.deletedActionCodes`, Abgleich in `saveWallet`, Vereinigung beim Import)
bleiben bis zu 1000 Einträge, die neuesten zuerst; die 1000 sind nur eine Obergrenze
gegen präparierte Importe. Das JSON-Backup schreibt die ganze Liste. Rest: Ein Gerät,
das zwischen zwei QR-Synchronisierungen mehr als 50 Löschungen verpasst, behält die
älteren Codes, bis ein JSON-Backup sie nachbringt (README).

**Abnahme.** Nach 51 Löschungen auf einem Gerät bringt der Import der alten Kopie (QR-Link
und JSON) den ersten Code nicht zurück. Ein `dc`-Block hat nie mehr als 50 Einträge. Der
Export eines Wallets mit höchstens 50 Löschungen bleibt Byte für Byte gleich.

## Phase 5: Randfälle (mit dem nächsten Release)

Alle S3, alle nachgestellt, alle unter einer Stunde.

### H5.1 Mengenfeld lehnt ungültige Eingaben ab (SUM-4)

`getAmount` (`wallet-ui.js:705-709`) macht aus „0“, „-5“ und „1e2“ eine 1 und aus
„2.5“ eine 2 (`sum/amount-parse.js`). Das Bearbeiten-Formular und das Guthaben lehnen
dieselben Eingaben über `parseCount` ab. Umsetzung: `getAmount` nutzt `parseCount`,
`bookDrink` meldet „Ungültige Menge.“. Abnahme in `tests/p4-6-pay-amount.test.js`.

### H5.2 Reservierte Namen fest abbilden (STO-5, SHELL-3)

`ensureNonReservedUserId` (`wallet-storage.js:56-68`) ruft für „theme“, „registry“ und
„device“ `makeUniqueUserId`. Jede Eingabe von „Theme“ auf der Startseite legt ein
weiteres Wallet an: `user-theme`, `user-theme-2`, … (`sto/s5-reserved-name.js`,
`shell/start-reserved-name.js`). Umsetzung: für reservierte Namen fest `"user-" + name`.
Die Aufrufer in `wallet-ui.js:110`, `:550` und im Import gegenprüfen. Abnahme in
`tests/p4-5-start-page.test.js`: zweimal „theme“, beide Male dasselbe Wallet.

### H5.3 Kein Sync-Partner aus dem eigenen Export (SUM-5)

Der Import trägt jede `deviceId` als Partner ein, auch die eigene
(`wallet-import-v2.js:1353-1390`). Wer den eigenen Link auf demselben Gerät öffnet,
sieht eine Sync-Zeile, die nach 10 Tagen rot wird (`sum/sync-self.js`). Umsetzung:
Eintrag überspringen, wenn der Schlüssel der eigene ist, und `pickActivePeer` filtert
ihn für alte Stände. Abnahme in `tests/p1-8-sync-peers.test.js`.

### H5.4 Raw-Ansicht nach Gerätewahl, Sync und Export (UI-6)

`rawCache` (`wallet-history-ui.js:352`) wird nur nach Buchungen geleert. Nach
Gerätewahl, „✅ passt“ und Export zeigt die Raw-Ansicht den alten Stand
(`ui/raw-stale.js`). Umsetzung: `rawCache` streichen oder in den drei Speicherpfaden
leeren.

### H5.5 Import-Suffix normalisieren (COD-3)

Bei einem Namenskonflikt hängt `resolveUserIdForImport` (`wallet-import-v2.js:1160-1165`)
die ersten vier Zeichen der ungeprüften `walletId` an. Ein handgebauter Import erzeugt
so „anna-<b>#“, das sich per Hash nicht öffnen lässt (`cod/userid-suffix.js`).
Umsetzung: das Suffix durch `normalizeUserId` schicken. Abnahme in
`tests/p1-1-normalize.test.js`.

### H5.6 Vollständig prozent-kodierter Link (SHELL-4)

`hashFromPastedLink` (`index-ui.js:370-381`) schneidet bei `%23` ab, dekodiert den Rest
aber nicht. Ein mit `encodeURIComponent` weitergereichter Link (`…%23i2%3A…`) gilt als
„Kein db-wallet-Link“ (`shell/paste-encoded.js`). Umsetzung: den Rest im `%23`-Zweig
dekodieren. Abnahme in `tests/p4-5-start-page.test.js`.

## Phase 6: Aus „Offen geblieben“ (zweite Runde, 2026-12-09)

Bestätigte Punkte aus § Offen geblieben, je mit rotem Test. Sie fahren mit Phase 5.

### H6.1 Gespeicherter Wert, der kein Objekt ist

Steht unter `db-wallet:<name>` gültiges JSON, das kein Objekt ist, warf `loadWallet`
bei `5`, `"x"` oder `true` (die Seite bootete nicht). Ein Array lud, aber eine Buchung
meldete Erfolg und ging in `JSON.stringify` verloren. Jetzt zählt so ein Wert wie
unlesbares JSON: ein leeres Wallet, die nächste Buchung schreibt ein gültiges.
Abnahme in `tests/p1-1-normalize.test.js`.

### H6.2 Hash-Wechsel während eines Imports

Kam ein Hash-Wechsel an, während ein Import noch entpackte (`handlingHash`), ging er
ohne Wort verloren: ein `#anna`, ein gescannter `acg:`-Code. Die Seite blieb beim
importierten Wallet. Jetzt merkt sich `handleHashChange` den neuesten solchen Hash
als Text (der Import schreibt die Adresszeile still um) und führt ihn danach aus,
außer der Import verlässt die Seite zur Vorschau. Abnahme in
`tests/h6-2-hash-queue.test.js`.

---

## Entscheidungen

Die Zählung setzt E1 bis E7 aus `improvement-plan.md` fort.

| Nr. | Frage | Empfehlung |
|---|---|---|
| E8 | Soll ein Import den Schlüssel eines Codes übernehmen, wenn die fremde Fassung neuer ist? (H4.1) | Ja. Sonst bleibt der alte QR auf jedem Zweitgerät gültig und bucht dort die neuen Werte. |
| E9 | Codec-2-Payload ohne `ck` ablehnen oder mit Warnung importieren? (H2.4) | Ablehnen. Betroffen sind nur Exporte aus Apps von vor dem 2026-06-21, der JSON-Weg bleibt. |
| E10 | Gelten die Buchungslimits auch für Action Codes, und was passiert mit vorhandenen Codes darüber? (H4.2) | Ja: Formulare lehnen ab, `acg:` Trinken bis 99, vorhandene Codes über dem Limit werden beim Einlösen abgelehnt. Gedruckte `acg:` mit 100 Getränken werden damit ungültig. |
| E11 | Lohnt ein neuer Codec-Block für das Wasserzeichen der Löschliste? (H4.3) | Erst zusammen mit der nächsten Codec-Änderung. Bis dahin die Grenze von 50 im README nennen. (Überholt, siehe unten.) |

**Entschieden (Nutzer, 2026-12-09):**

- **E8: Ja.** Ist die fremde Fassung eines Codes neuer (`remoteUpdated > localUpdated`,
  strikt wie bisher), übernimmt der Import auch den Schlüssel. H4.1 ist frei.
- **E9: Ablehnen.** Ein Codec-2-Payload ohne `ck` wird abgelehnt. H2.4 wie oben.
- **E10: Eine Regel für alle Limits.** Ein Action Code bucht nie mehr, als eine Buchung
  von Hand erlaubt (99 Getränke, 999 Guthaben; global Trinken bis 99, Guthaben bis
  100). Geprüft wird beim Anlegen, Bearbeiten und Einlösen; Gespeichertes und
  Importiertes bleibt unangetastet, der Deckel 1e9 in `normalizeAmount` bleibt. Details
  in H4.2.
- **E11: Lokal alles merken, nur im QR kürzen.** Kein Wasserzeichen, kein neuer Block.
  Die 50 gelten nur für den `dc`-Block, lokal und im JSON bis 1000. Details in H4.3.

Damit sind alle vier Entscheidungen da, Phase 4 ist frei.

## Geprüft, ohne Befund

- **Codec.** Round-Trip über 800 Zufalls-Wallets (4 Geräte, Edits von Edits, Tombstones
  von Tombstones, viele Events je Minute): IDs, Salden und Reihenfolge gleich
  (`cod/roundtrip-prop.js`). 20 000 mutierte Payloads mit neu berechnetem `ck`: nur
  `corrupt`/`truncated` oder gültig, keine Ausnahme ohne Code, kein Lauf über 200 ms
  (`cod/fuzz-decode.js`). Zählerfelder sind durch die 2-MB-Grenze gedeckelt.
- **Konvergenz.** 190 Läufe mit 3 Geräten und je 40 Zufallsaktionen (Buchen,
  Bearbeiten, Löschen, Undo, Teil-Syncs über den echten Codec), auch mit
  `TZ=Europe/Berlin`: Danach zeigen alle Geräte dieselbe Summary und dieselbe
  Reihenfolge (`sum/converge.js`).
- **Datenschicht.** Re-Mint bei kollidierender eigener ID hängt `ref` und `supersedes`
  um. `appendEvents` rollt bei vollem Speicher sauber zurück. Der `walletId`-Schutz
  hält gegen einen veralteten Tab nach Reset. `syncPeers` und `deletedActionCodes`
  sind gegen `__proto__` dicht. Die Migration ist deterministisch, ein Lesen schreibt
  nicht.
- **Buchungslogik.** Saldo-Faltung, `LIMITS` im Mengenfeld und beim Bearbeiten,
  `parseCount`, die Bezahlgrenze bei gleicher Menge, Undo einer Bezahlung.
- **Action Codes.** `ac:` bucht Typ und Betrag aus dem gespeicherten Code, falscher
  oder rotierter Schlüssel und gelöschter Code werden abgelehnt, „Zurück“ bucht nicht
  erneut. `acg:` ohne, mit einem und mit mehreren Wallets.
- **Wallet-Seite.** Keine doppelten Listener nach einem Wallet-Wechsel. „Rückgängig“
  in der Meldung, Zeilen-Löschen und Reset prüfen das offene Wallet. Doppelklick auf
  „Bezahlen“ bezahlt nicht doppelt.
- **PWA.** `APP_SHELL` deckt alle geladenen und nachgeladenen Dateien, die
  Manifest-Icons und die `cp`-Zeile. Jeder Fetch-Pfad endet in einer Response.
  `check-sw-version.sh` hält bei Umbenennung, Merge-Commit und Force-Push. Die CSP
  reicht für Canvas und Downloads. `confirmDialog` beendet eine erste Frage mit
  `false`, wenn eine zweite kommt.

## Offen geblieben

Zweite Runde (2026-12-09), jeder Punkt am Code oder mit einer Nachstellung geprüft:

| Punkt | Ergebnis |
|---|---|
| Echtes v1-ID-Format | Bestätigt, in H2.1 behoben (Sequenzen ab 2^40). |
| Doppelte Legacy-IDs in einem v1-Record | Kein Paket. Die Migration gibt den Dubletten verschiedene IDs (Kollisions-Bump), ein Tombstone trifft die letzte Kopie; das Ergebnis ist deterministisch. Ein echter v1-Record kommt so nicht zustande, der v1-Merge dedupliziert nach ID. |
| Gespeicherter Wert, der kein Objekt ist | Bestätigt, H6.1. |
| `handlingHash` verwirft einen zweiten Hash | Bestätigt, H6.2. |
| `deleteEntry`, während ein anderer Tab bearbeitet | Kein Paket. Ein Edit behält die Root-ID, die Löschung trifft die bearbeitete Fassung derselben Zeile; „A delete of the root wins over a concurrent edit“ ist so gewollt (CLAUDE.md). Der Fragetext nennt dann die alte Fassung. |
| Codes mit gleichem `updatedAt` | Kein Paket. Die Reihenfolge ist deterministisch (`updatedAt`, `createdAt`, `id`), ein Gleichstand bleibt lokal; verschiedene Fassungen entstehen nur bei zwei Edits in derselben Millisekunde. |
| Deckel 10 Codes beim Abgleich zweier Tabs | Kein Paket. Der älteste Code fällt, der Tab meldet es (O3.3, `trimNotice`), nachgestellt mit 9 + je einem neuen Code pro Tab. |
| Sommer-/Winterzeit in `editEntry` | Kein Paket. In `Europe/Berlin` landet der Eintrag am gewählten Tag; 02:30 am Umstellungstag im März wird 03:30. |
| gzip-Bombe in echter `DecompressionStream`-Kette | Kein Paket. 200 MB Nullen (204 KB gepackt) brechen nach 20 ms bei 2 MB ab, rund 6 MB RSS; der Import meldet „too-large“. |
| `make-icons.js --check`, `upgrade-check.js 5e81555` | Beide ohne Befund (rc 0, 21/21 OK). |
| Echter Browser (Layout, Fokus), O1 | Offen, hier nicht prüfbar. |

## Anhang: Nachstellungen

Aufruf aus dem Repo-Root: `node docs/bughunt-repro/<pfad>`. Die Skripte laden die
Originalmodule über `tests/harness.js`, geben ihr Ergebnis aus und ändern nichts.

| Paket | Skript |
|---|---|
| H2.1 | `cod/oid-edit-divergence.js`, `cod/highseq-edit.js`, `sto/s1-maxseq.js` |
| H2.2 | `sto/s6-key-rotation-revert.js`, `sto/s3-device-symbol.js` |
| H2.3 | `sto/s4-huge-ts.js` |
| H2.4 | `cod/truncate-se-permanent.js`, `cod/truncate-codec2.js` |
| H2.5 | `shell/sw-foreign-caches.js` |
| H2.6 | `sto/s2-reset-seq.js` |
| H3.1 | `ui/edit-carry.js`, `ui/confirm-switch.js`, `sum/book-switch.js`, `ui/pay-carry.js` |
| H3.2 | `ui/export-race.js` |
| H3.3 | `act/r1-acg-stuck-hash.js` |
| H3.4 | `act/r3-panel-quota.js` |
| H3.5 | `sum/undo-confirm.js` |
| H3.6 | `sum/edit-cross-pay.js` |
| H3.7 | `ui/deleted-elsewhere.js` |
| H4.1 | `act/r4-edit-sync.js` |
| H4.2 | `act/r2-limits.js` |
| H4.3 | `act/r6-deleted-cap.js` |
| H5.1 | `sum/amount-parse.js` |
| H5.2 | `sto/s5-reserved-name.js`, `shell/start-reserved-name.js` |
| H5.3 | `sum/sync-self.js` |
| H5.4 | `ui/raw-stale.js` |
| H5.5 | `cod/userid-suffix.js` |
| H5.6 | `shell/paste-encoded.js` |
| ohne Befund | `cod/roundtrip-prop.js`, `cod/fuzz-decode.js`, `sum/converge.js`, `act/r5-label.js` |
