# Job Scanner: How It All Works

A plain-English guide for Ohio Valley AV. For the one-time setup steps (GitHub Pages, putting the app on phones, Power Automate), see `SETUP.md`.

- **Tech app:** https://knewsomeohvav.github.io/job-scanner/
- **Office pages** (each links to the other two):
  - Job QR codes: https://knewsomeohvav.github.io/job-scanner/jobqr.html
  - Material labels: https://knewsomeohvav.github.io/job-scanner/labels.html
  - Update material list: https://knewsomeohvav.github.io/job-scanner/convert.html

---

## The big picture

Job Scanner is a website that techs save to their phone's home screen, where it behaves like an app. Techs use it to record two things on a job:

1. **Materials used:** scan the QR sticker for each material and enter how many.
2. **MAC addresses:** scan the MAC barcode on each device and note where it's going.

When they're done, the app builds an Excel file and the tech emails it from the phone. In short:

> **Office** prints job QR codes and material stickers → **Tech** scans the job, then materials or MACs → **Phone** makes an Excel file → **Email** to the office.

**What lives where**
- **GitHub** holds the app and two lists: the **material list** (`materials.csv`) and the **device types** (`devices.csv`). GitHub Pages serves them as the website for free.
- **Each phone** holds the jobs its tech is working on. Job data **never goes to GitHub or any server**. It only leaves the phone in the email the tech sends.
- **Your computer** holds the project folder (`~/projects/job-scanner` in WSL). You change files there and push them to GitHub, and phones pick the changes up.

---

## How a tech uses it

1. **Open the app.** On the home screen, enter your name, and your van # for materials jobs. The phone remembers both.
2. **Pick the type of job:** **Materials used** or **MAC addresses**.
3. **Pick the job.** Either:
   - **Scan job QR code** from the job packet or a label,
   - tap a **recent job** already used on this phone, or
   - **type** the job # and name. Double-check it, since the file goes to the office under that job # and name.
4. **Scan.**
   - **Materials:** scan a sticker and enter the quantity. For returns, tick **Return to stock**; it goes on its own line. Scanning the same item again asks **Update quantity**, then **Add** or **Remove**. If a sticker won't scan, use **Type an item #**.
   - **MACs:** scan the MAC. Fill in **Location**, **Device type** (the name fills in automatically: DEC-01, DEC-02, ...), and optionally **Model** and **Serial**. In the warehouse you can scan MACs with no location or name; they're tagged **Needs details** until someone fills them in by tapping the MAC.
5. **Send.** Tap **Finish & send to office**, type or tap the email address, and choose **Mail** (or Outlook). The address is copied, so paste it into the **To** line. Send the email, then tap **Yes, mark as sent**.

**Good to know for techs**
- **It works with no signal.** Jobs are saved on the phone as they go, even if the app is closed. If there's no signal when sending, the email waits in the Outbox.
- **"Mark as sent" is the tech's word for it.** The app can't see whether the email actually left, so check the Outbox if signal was poor.
- **Unsent jobs stay** under **Not sent yet** until they're sent or deleted. Editing a sent job moves it back there, tagged "Changed since sent".
- **Aim first, then press Scan.** The camera ignores every code until the **Scan** button under the picture is pressed. Each press looks for up to 3 seconds. If it finds nothing, hold steady and press it again.
- **Busy labels:** the scanner ignores barcodes that can't be what it's looking for and shows "Skipped..." with a **Use it** button in case it guessed wrong. If a code has several MACs (like Sony boxes), it asks which one to use.
- **Camera trouble:** **Take a photo instead** reads a still photo.
- **Updates:** the app checks for updates whenever it's opened or comes back on screen with signal. **Check for updates** on the home screen does it straight away.

---

## How the office side works

### Job QR codes (`jobqr.html`)
There's no job list to keep up to date. When a job starts, type its job # and name and print either a **full page** for the job packet or **Avery 5160 labels** for boxes, folders or vans. The code holds just the job # and name, so it works offline and never needs updating. Scan one with the app before handing them out.

### The material list (`convert.html`)
The office keeps the Material Sheet as usual (the `.xls` with the **Full List** tab). When it changes:
1. Drop it on the **Update material list** page. It shows what's **new**, **removed** and **changed** compared with the list the app uses now, plus any problems.
2. Download `materials.csv`, then put it in the project folder and push it (see the **Cheat sheet** below).
3. Phones pick up the new list the next time they open with signal.

**What the converter needs from the Material Sheet**
- A heading row with **Item #**, **Item Description** and **Manufacturer**. The columns can move.
- Category rows (WIRE, CABLES, ...) with **no item #**.
- The "Additional items used that are not listed above" section at the bottom. Everything from there down is ignored.

### Material stickers (`labels.html`)
Pick items by searching, by category, or with **Add all**. Set copies, click the first empty spot on a part-used sheet, and print on Avery 5160. Each sticker's QR code holds just the item #.

- **New items:** the converter's **Add the new items to the label page** button queues them for you. Do this **after** pushing the new `materials.csv` so the label page knows the new items.
- **Print settings:** Letter paper, **100% / Actual size**, headers and footers off.

### Device types (`devices.csv`)
This is the list of device types techs choose from for MAC jobs (CP, TP, DEC, ...). Each row is `Prefix,Description`. Edit it in the project folder and push it the same way as `materials.csv`.

---

## Cheat sheet: updating the material list

Run these in your WSL terminal (Ubuntu).

**1. Go to the project and get any changes from GitHub first**
```bash
cd ~/projects/job-scanner
```
```bash
git pull
```

**2. Copy the downloaded file into the project.** This replaces the old one; your browser saves to Windows' Downloads folder.
```bash
cp /mnt/c/Users/knewsome/Downloads/materials.csv ~/projects/job-scanner/materials.csv
```
If Windows saved it as `materials (1).csv` because an older one was already there, copy that file instead (keep the quotes):
```bash
cp "/mnt/c/Users/knewsome/Downloads/materials (1).csv" ~/projects/job-scanner/materials.csv
```

**3. Check it looks right before sending**
```bash
git status
```
```bash
git diff --stat
```
You should see only `materials.csv` changed. `git diff materials.csv` shows each changed line; press `q` to quit.

**4. Commit and push** (enter your SSH key passphrase if asked)
```bash
git add materials.csv && git commit -m "Update material list" && git push origin main
```

**5. Check it's live.** After a minute or two, open the **Update material list** page and drop the same Material Sheet on it again. It should say it's the **same as the materials.csv on the site**. On a phone, tap **Check for updates**.

**6. Print stickers for new items:** on the converter page, click **Add the new items to the label page**, then print them from the label page.

**Clean up Downloads afterwards** so next time the file isn't saved as `materials (1).csv`:
```bash
rm /mnt/c/Users/knewsome/Downloads/materials*.csv
```

### Other commands you may need

| To do this | Run |
|---|---|
| See what's changed and whether you're ahead of GitHub | `git status` |
| See recent changes | `git log --oneline -10` |
| Push after `git commit` worked but the push didn't | `git push origin main` |
| Push is **rejected** ("fetch first" or "non-fast-forward"), because something was changed on GitHub's website | `git pull --rebase` then `git push origin main` |
| Throw away a change to `materials.csv` you haven't committed yet | `git restore materials.csv` |
| Undo the last update you already pushed (makes a new commit that puts the old list back) | `git revert HEAD` then `git push origin main` |
| Update the device types | edit `devices.csv`, then `git add devices.csv && git commit -m "Update device types" && git push origin main` |
| Open the project folder in Windows Explorer | `explorer.exe .` (from inside the project folder) |

**Tips**
- **Stage files by name** (`git add materials.csv`). Don't use `git add -A` or `git add .`, which can pick up stray files.
- Running `git pull` first saves you from rejected pushes.
- **Avoid editing files on GitHub's website.** It's possible, but then you must `git pull` before your next change.

---

## Things you might not have thought about

**Material stickers and item numbers**
- **Changing an item # on the Material Sheet breaks the old stickers for it.** The sticker's QR code holds the old number, so the app shows **Not on sheet** when it's scanned. Reprint that item's stickers after the update.
- **Removing an item from the Material Sheet** has the same effect on its existing stickers. The tech can still save it, and the app warns them, but the Excel file doesn't mark it.
- **Keep the Material Sheet's layout.** Tell the office person: keep the heading row, keep category rows with no item #, and keep the "Additional items used that are not listed above" section at the bottom. The converter warns about duplicate item numbers and missing descriptions, so read its warnings before downloading.

**Jobs on the phone**
- **Jobs live only on the phone until they're sent.** Deleting the app from the home screen, or clearing Safari's website data, **erases unsent jobs**. Ask techs to send before doing either, and before getting a new phone.
- **The phone's copy of the app** updates when it opens with signal. A phone that's been offline a long time runs the version it last saw, and that's fine.

**The website**
- **The GitHub repository is public.** Anyone with the link can see the app, the material list and the device types, but never job data, since that's only on phones and in emails. If that ever matters, see "Moving to Azure" in `SETUP.md`.
- **Kept out of search engines:** every page tells Google and other search engines not to list it, so the site only reaches people who have the link. It's not a lock: anyone with the link can still open it.
- **The office pages need internet.** They load their QR code and Excel tools from the web each time. Use them on an office computer.
- **It's free:** GitHub Pages has no cost at this size.

**Email and records**
- **Email:** techs type the recipient each time, and the phone remembers recent addresses. To suggest a default address on new phones, set `sendToEmail` in `config.json` (it still has the placeholder `materials@yourcompany.com`).
- **Saving emailed jobs to OneDrive:** the Power Automate flow in `SETUP.md` (section 6) isn't set up yet. Once it is, techs sending to anyone else should **Cc** the watched mailbox.
- **Materials files** are laid out like the Material Sheet and print on letter paper, one page wide. The job details are at the top, and anything returned is listed under **RETURN TO STOCK** at the bottom.
- **MAC files** paste straight into the IP schedule's **Devices** sheet: copy columns **A–E** only. Columns F onward in the schedule are formulas, and the extra columns in the Excel file are for reference.

**Files in the project folder**
- `HANDOFF.md` is the technical notes for a future Claude session (bring it along if you ask for changes later). `GUIDE.md` is this file. Neither affects the app.
- `sample-MACs.xlsx` and `sample-Materials.xlsx` were test files and can be deleted.
- `tests/logic-test.js` checks the app's logic: run `node tests/logic-test.js .` after any change to `index.html`.

---

## Before and during field testing

**Not yet checked**
- **Label alignment:** print a page on plain paper and hold it against an Avery 5160 sheet.
- **Android:** sending the Excel file, if any tech uses Android. Some Android phones send a `.csv` instead, with the same columns.
- **Outlook on iPhone:** check that the attachment arrives (Mail works).
- **Power Automate:** the flow isn't set up yet.

**Worth asking testers**
- Do any stickers or MAC labels scan slowly or not at all? Note the item # or the device.
- Is anything about picking the job, entering quantities or sending confusing?
- Did any email fail to arrive after the tech tapped **Mark as sent**?
