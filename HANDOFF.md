# Job Scanner – Handoff Notes (2026-12-21)

Bring this file into a new session to pick up where we left off.

## What the project is

A phone web app (PWA) for Ohio Valley AV field techs, hosted free on GitHub Pages, that installs to the home screen and works offline.
Techs pick a job, then either:
- **Materials used**: scan material stickers and enter quantities (with "Return to stock" for negatives), or
- **MAC addresses**: scan device MACs by room and device.

The job is exported as an Excel file (CSV on phones that can't share Excel files) and sent to the office by email through the phone's Share sheet. A Power Automate flow saves emailed attachments to OneDrive.

| File | Role |
|---|---|
| `index.html` | The whole app (plain HTML/JS, no build step). Uses the `html5-qrcode@2.3.8` scanner from jsDelivr. |
| `sw.js` | Service worker for offline use. Network-first for app files and data, cache-first for the scanner library. |
| `manifest.json`, `icon.png` | Home-screen name and icon |
| `config.json` | Company name and `sendToEmail` (the office mailbox) |
| `jobqr.html` | Office page: makes a job QR code (job # and name) as a full page or Avery 5160 labels |
| `convert.html` | Office page: Material Sheet (.xls/.xlsx, Full List tab) → `materials.csv`, with new/removed/changed against the live file |
| `labels.html` | Office page: prints material QR labels on Avery 5160, any items and copies, from any start position |
| `devices.csv` | Device types for MAC jobs (`Prefix,Description`), edited by the office |
| `materials.csv` | Material sheet (`Item #,Description,Manufacturer,Category`), 189 items, edited by the office |
| `SETUP.md` | Setup guide for the office: GitHub Pages, phones, Power Automate, a later move to Azure |
| `tests/logic-test.js` | Automated check of the app's logic (see Testing) |

Data is stored on the phone in `localStorage` under the key `jobscanner_v1`.

## Decisions made

- **The MAC CSV does not get a Van column.** It isn't needed (only the materials CSV has Van).
- **Commas in quantities:** "1,000" means a thousands separator (1000), and a lone "2,5" means 2.5.
- **Weak-signal timeout is 3 seconds** (`LOAD_TIMEOUT_MS`), but only once saved copies exist. On first use the app waits for the download, since there's nothing to fall back on.
- **Editing a job that was already sent** sets it back to unsent (`sent=false`, `resend=true`). It shows under "Not sent yet" with a "Changed since sent" tag.
- **Possible product barcodes in MAC mode** (UPC or EAN, or 12–13 digits only) prompt the tech: Scan again / Keep it (marked Check) / Cancel.
- **Loose sticker matching:** an exact match is tried first. Then spaces, punctuation and a trailing "(COLOR)" are ignored, and "New # XXX" numbers in the description work as aliases. If two items look the same this way (currently `B6-4K2-3` and `B6-4K2-.3`), only an exact match is accepted, so the app never guesses.
- **Repeat scans (materials):** the prompt says just "Update quantity". The next screen has an amount, a "Return to stock (separate line)" box, and **Add** / **Remove** buttons. You can't remove more than is there. Each item can have two lines on a job, one used and one returned to stock (`applyQty`, `lineFor`; return lines carry `ret: true`). Editing a line keeps its type.
- **Dark mode** follows the phone's setting (CSS variables, `prefers-color-scheme: dark`).
- **Van # is required** to start a Materials job, not a MAC job.
- **Home-screen scanning on iPhone (unconfirmed fix):** scanning worked in Safari but not from the home-screen icon. The browser's experimental BarcodeDetector is now off, so the scanner's own decoder is always used. The scan box has a 50px minimum, and the scanner has a **Take a photo instead** button that reads a still photo (`scanPhoto`, `scanFileV2`). Needs testing on a real iPhone from the home-screen icon.
- **MAC jobs:** the fields are Room, Device type, Device name, Model and Serial number.
  - **Device type** is a list from `devices.csv` (`Prefix,Description`), copied from the Prefixes sheet of the IP schedule template (e.g. OSU Hayes Hall 304, job 26-5856). The office can edit it.
  - Picking a type fills in **Device name** as the next free number on that job (`nextDeviceName`: DEC-01, DEC-02, ...). The name can be edited, or set the type to "Other" and type any name. The app warns if a name is already used on the job.
  - **Model** can be typed or scanned. It stays filled in for the next device of the same type and clears when the type changes. **Serial number** is optional, can be typed or scanned, and clears after each MAC.
  - The "Room" field is now labelled **Location**, to match the schedule.
  - MAC export columns: A–E match the IP schedule's **Devices** sheet (**Device name, Location, Manufacturer, Model, MAC address**), so the office copies A–E and pastes them in. Manufacturer is left blank. After that come Serial Number, Check, Scanned Value, Job Number, Job Name, Date, Technician, Job On List. Don't paste past column E: the schedule's F onward (IP address, Method, ...) are formulas.
  - The service worker is now `v3`, with `devices.csv` in its saved files.
- **Jobs are sent as Excel `.xlsx` files** (`buildXLSX`, made in the app with no library: an uncompressed zip with a sized-column sheet, bold frozen header and filters). All values are text except Qty, so job and item numbers and MACs keep their exact form. If a phone can't share an Excel file (Chrome on Android may not), it sends the same columns as `.csv` instead. `buildCSV` is kept for that.
- **Material stickers are QR codes** (Avery 5160 sheet, 189 labels). Each QR holds only the item #, and all 189 match the sheet exactly. The Materials scan uses a **square** box (`opts.square`); MAC, Model and Serial scans keep the short, wide box.
- **Scan box shape:** `#reader` is `flex:none` so it's exactly as tall as the camera picture. The library shades its whole element but sizes the box from the video, so the old `flex:1` stretched the box taller and off the real scan region.
- **MACs without location or name:** Scan MAC no longer needs them (warehouse receiving). Lines missing either are tagged **Needs details** and counted in the list header. Tapping a MAC opens `editMacLine`: Location (suggests ones already used on the job), Device type (fills the next free number), Device name, Model, Serial (both scannable), Save / Remove. Sending warns if any MACs still need details, with Send anyway / Go back.
- **No job list (2026-12-21):** `jobs.csv` was removed. Techs start a job by scanning a job QR code made on `jobqr.html`; the code holds `JOB|<job #>|<job name>`, and `|` in a name becomes `/`.
  - Other ways in: **Recent jobs on this phone** (`recentJobs`, from saved jobs) or typing the job # and name.
  - Each job stores `job.entry` (Scanned / Typed; jobs started from Recent keep the original), shown in the export's **Job Entry** column, which replaces "Job On List". Older saved jobs show "From list".
  - Typed jobs get a "double-check" banner. The Materials scanner names a job code as "job QR code, not a material".
  - Service worker `v4` no longer caches `jobs.csv`. Job ids now have a random suffix: two jobs made in the same millisecond used to share an id.
  - Tested: job codes from `jobqr.html` decode correctly (versions 1–6, including a long name) and parse in the app.
- **No login, kept out of search engines (2026-12-21):** the user chose no login. Nothing sensitive is on the site (no prices, and job data never leaves the phones except by email). All four pages have `<meta name="robots" content="noindex, nofollow">`. There's deliberately **no `robots.txt`**: on a project site it would sit at `/job-scanner/robots.txt`, where crawlers don't look, and a Disallow would stop crawlers from seeing the noindex tag. If privacy is needed later, the options discussed were Cloudflare Pages (private repo, free; Access login is easiest with DNS on Cloudflare) or Azure Static Web Apps (Microsoft 365 login). The domain and website are probably at GoDaddy. A custom subdomain on GitHub Pages is one CNAME record.
- **Materials file laid out for printing (2026-12-28, replaces the wide table for Materials; MAC files are unchanged):** the office prints it and files it with the job. `materialsForm` builds the rows and `materialsXML` the sheet.
  - Date, Employee, Van #, Job # and Job Name appear once at the top. Columns are Qty (left-aligned, still a number), Item #, Item Description, Manufacturer. The job details, item #s and manufacturers are bold, like the office sheet. Column widths are 9, 25, 64.15, 13.23: the same total as its Full List tab (6.69, 21, 70.46, 13.23), with room moved from the description so long amounts and bold item #s fit. Returns go under a RETURN TO STOCK heading as positive amounts.
  - The Job Entry, On Material Sheet and Return to Stock columns are gone from Materials files. Job Entry is still in MAC files.
  - Letter portrait, fit to one page wide, headings repeat on each page, job # and page number in the footer. Row heights are estimated in `linesNeeded`, because phone previews don't always size wrapped rows. The CSV fallback uses the same rows.
- **Material Sheet converter (`convert.html`):** reads the office's `1- Materials Sheet MMDDYY.xls` in the browser with SheetJS (`xlsx@0.18.5` from jsDelivr).
  - It uses the **Full List** tab (the **Worksheet** tab is a blank form). It finds the heading row by its `Item #` and `Description` cells, so the columns can move. A row with no item # and only a description is a category heading (WIRE, CONNECTORS, ...), and reading stops at "ADDITIONAL ITEMS USED THAT ARE NOT LISTED ABOVE" / "RETURN TO STOCK".
  - Whitespace is collapsed, because the sheet has double and trailing spaces (e.g. "Windy City "). The output has no BOM, `\n` line endings and quotes only where needed.
  - Tested: the 8/10/26 sheet converts **byte-for-byte** to the current `materials.csv` (189 items). An edited copy showed the right new/removed/changed items and warned about a duplicate.
  - It compares against the live `materials.csv`, and can queue new items on the label page's list (same `localStorage` key).
- **Label printing (`labels.html`):** a separate office page, not part of the tech app. It loads `materials.csv` and makes QR codes with `qrcode-generator@1.4.4` from jsDelivr (EC level M, 4-module quiet zone, item # only). The layout matches the original Avery 5160 PDF: QR 0.82" on the left, item # in 11pt bold, stepping down to 9pt and then wrapping, description in 6.5pt. You pick materials (search, category, or a custom item #) and copies, then click the first free label on a part-used sheet. The list and start position are kept in `localStorage`. All 189 generated codes were decoded and matched in the app (189/189). Print alignment still needs checking on a real sheet.
- **Name / van # reminders** on the home screen update as the fields are typed in or cleared (`techBanner`), not only when the screen opens.
- **Scan button on the camera screen (2026-12-28):** techs said it scanned too fast and grabbed codes they didn't want. The camera still decodes all the time, but `scan()` ignores results unless `#scanGo` (**Hold to scan**) is held down. A single press that looked for 3 seconds was tried first; techs wanted press-and-hold. It applies to every scan type; the photo fallback is unchanged. `.view` trims the camera picture evenly on short screens so the button stays visible.
- **Crowded labels:** the scan box is short and wide, so one barcode fits in it. Each scan type passes over codes that can't be what's wanted and keeps scanning, showing "Skipped … : reason" with a **Use it** button: MAC scans skip codes with no MAC and UPC/EAN codes (`MAC_ACCEPT`), Materials scans skip codes not on the sheet, Model scans skip UPC/EAN and numbers-only codes, Serial scans skip UPC/EAN. The photo fallback isn't filtered.
- **QR codes with several values** (e.g. a Sony box: `FW-55BZ30P UCF,4000961,58:18:62:2C:DE:73,C4:13:75:AE:24:55,C4:13:75:AE:24:56,B0000BA76033,06/26,F12703600`): for a MAC, the tech picks from the MACs found (`allMacs`; the first is usually wired/Ethernet, and the printed label says MAC-E/W/B). Colon/dash/dot MACs take priority over bare 12-hex runs, because `B0000BA76033` is also 12 hex digits. For Model or Serial, the tech taps which comma-separated part to use (`pickField`).
- **Updates without force-quitting:** a home-screen app on iPhone resumes instead of reloading. When it comes back on screen (at most every 2 minutes), and when **Check for updates** on the home screen is tapped, it reloads the lists. It also compares the server's `index.html` script with its own (`APP_CODE`, `newerAppCode`) and reloads the page if the code changed. It won't reload automatically while a dialog or the scanner is open; jobs are in `localStorage`, so a reload loses nothing.
- **Techs enter the recipient email when sending** (2026-12-19, replaces the fixed office address). The Send dialog asks for the address and checks it's one valid address. It's prefilled with the last address used for that job, then the phone's last address, then `sendToEmail` from `config.json` if it isn't the placeholder. Up to 8 recent addresses (`S.emails`) can be tapped. The address is saved on the job (`sentTo`) and copied to the clipboard, because the Share sheet can't fill in the To line. The red "email not set up" warning was removed.
- **Service worker** version bumped to `v2`. Offline, only opening the app falls back to the saved `index.html`. A data file that was never saved fails, so the app uses its own saved copy.

## Fixes completed this session

1. **Older iPhones:** removed regex lookbehind from `normalizeMac`. iOS before 16.4 couldn't read it, so the whole app failed to load.
2. **Weak signal:** startup no longer hangs. Data downloads time out after 3 seconds and fall back to the saved copies.
3. **Sent jobs:** edits move the job back to "Not sent yet" (see Decisions).
4. **Product barcodes:** UPC/EAN codes are no longer silently accepted as MAC addresses.
5. **Sticker matching:** loose matching against the material sheet (`findMaterial`, `buildLoose`).
6. **Camera:** cancelling before it finishes starting no longer leaves it running.
7. **Quantities:** comma handling (`parseQty`).
8. **Saved data:** the app requests persistent storage (`navigator.storage.persist()`).
9. **Email warning:** shown while the office email isn't set up.
10. **Offline fallback:** fixed in `sw.js`, version bumped to `v2`.

Debug and test functions are reachable from the browser console as `window.JobScanner` (`findMaterial`, `parseQty`, `looksLikeProductCode`, `changed`, and others).

## Open items / next steps

Live at https://knewsomeohvav.github.io/job-scanner/ (repo `knewsomeohvav/job-scanner`, pushed over SSH). The user commits as `knewsome` with their GitHub noreply address and pushes from their own terminal; Claude's sandbox can commit but not push. Stage files **by name**, never `git add -A`: the sandbox leaves placeholder files (`.bashrc`, `.mcp.json`, `.vscode`, `.idea`, `.claude/`) that must not be committed. `GUIDE.md` is the plain-English guide and cheat sheet for the user.

Confirmed working on the user's iPhone: home-screen install, scanning, job QR codes, and **offline use** (2026-12-21).

- [ ] **Field testing** with techs is next.
- [ ] **Label alignment:** print on plain paper and check it against an Avery 5160 sheet.
- [ ] **Android:** check Excel sharing (it falls back to `.csv` if the phone refuses `.xlsx`).
- [ ] **Outlook on iOS:** check that the attachment arrives, and that pasting into the To line works.
- [ ] **Power Automate** flow (SETUP.md section 6) isn't set up. It only saves jobs sent to the mailbox it watches, so other recipients need that mailbox on Cc.
- [ ] **Optional:** a suggested email in `config.json` (`sendToEmail`, still the placeholder).
- `sample-MACs.xlsx` / `sample-Materials.xlsx` are untracked test files and can be deleted.

## Testing

Node is installed in WSL:

```bash
node tests/logic-test.js .
```

The test checks: MAC parsing, product-barcode detection, quantity parsing, material matching (including the ambiguous pair), sent-job edits, recipient email checks and the recent list, and that startup takes about 3 seconds on a slow network. Last run: all passed.
