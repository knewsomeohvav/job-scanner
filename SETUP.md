# Job Scanner – Setup Guide (GitHub Pages test version)

## What's in this folder

| File | What it is | Who edits it |
|---|---|---|
| `index.html` | The app | Nobody (send changes to Claude) |
| `sw.js` | Lets the app work with no signal | Nobody |
| `manifest.json`, `icon.png` | Home-screen name and icon | Nobody |
| `config.json` | Company name, and optionally a **suggested email address** for phones that haven't sent a job yet | Office, once |
| `jobs.csv` | List of active jobs techs pick from | Office, whenever jobs start/finish |
| `materials.csv` | The material sheet (item #, description, manufacturer, category) | Office, when the material sheet changes |
| `convert.html` | Turns the office Material Sheet (.xls/.xlsx) into `materials.csv` and shows what changed (see *Updating the material list from the Material Sheet*) | Office, when the Material Sheet changes |
| `labels.html` | Page for printing material QR labels on Avery 5160 sheets (see *Printing material QR labels*) | Office, as needed |
| `devices.csv` | Device types for MAC jobs (`Prefix,Description`, e.g. `DEC,Decoder / receiver`). Techs pick one and the app numbers them DEC-01, DEC-02, ... | Office, when types change |

## 1. Put it on GitHub Pages (about 15 minutes)

1. Create a free account at github.com (use a company email).
2. Click **+ → New repository**. Name it `job-scanner`. Leave it **Public** (GitHub Pages is free for public repos; the files only hold your job list and material list. Scans never go here). Click **Create repository**.
3. On the new repo page, click **uploading an existing file**. Drag in **every file in this folder** (not the folder itself). Click **Commit changes**.
4. Go to **Settings → Pages**. Under *Branch*, choose **main** and **/ (root)**, then **Save**.
5. After a minute or two the page shows your link, like `https://yourname.github.io/job-scanner/`.

## 2. Email address (optional)

Techs type in who each job goes to when they tap **Send**, so jobs can go to different people. The phone remembers recently used addresses so they can tap one instead of typing it.

If most jobs go to one mailbox, you can suggest it: on GitHub, open `config.json` → pencil icon → change `sendToEmail` to that address → **Commit changes**. It's filled in on a phone that hasn't sent anything yet. Leave it as `materials@yourcompany.com` to suggest nothing.

The phone can't fill in the email's **To** line itself when a file is attached. The app copies the address, so the tech taps **To** and pastes it.

## 3. Put it on each phone

1. Open the link in **Safari** (iPhone) or **Chrome** (Android) **while connected to the internet**.
2. iPhone: Share button → **Add to Home Screen**. Android: ⋮ menu → **Add to Home screen** / **Install app**.
3. Open it from the home-screen icon, enter the tech's name and van #, and allow the camera when asked.
4. Open it once with signal so it saves itself for offline use. After that it works with no signal.

## 4. Day-to-day for techs

1. Open the app → **Materials used** (or **MAC addresses**) → pick the job.
2. **Scan** → enter quantity → Save. Turn on **Return to stock** (or type a minus) for returns.
3. Scanning something already on the job asks **Update quantity** (adds to it) or **Cancel scan**.
4. Sticker won't scan? **Type an item #** and pick it from the list.
5. When finished: **Finish & send to office** → choose **Mail** → send to the address shown → tap **Yes, mark as sent**.

Unsent jobs stay on the phone (even if the app is closed) until they're sent or deleted.

## 5. Updating the job list or material list

On GitHub, open `jobs.csv` (or `materials.csv`) → pencil icon → edit → **Commit changes**.
Keep the first row (the headings) as is. Phones get the update the next time the app is opened with signal.

Tip: you can edit the CSV in Excel, then on GitHub use **Add file → Upload files** to replace it (keep the same file name, save as *CSV UTF-8*).

## Updating the material list from the Material Sheet

When the office updates the Material Sheet (the `.xls` with the **Full List** tab):

1. Open **https://USERNAME.github.io/job-scanner/convert.html** on a computer and drop the Material Sheet onto it. The file is read in the browser and isn't uploaded anywhere.
2. Check the summary: how many items are **new**, **removed** and **changed** compared with the current list, plus any warnings (an item # listed twice, an item with no description).
3. Click **Download materials.csv**, replace `materials.csv` in the project folder with it, then send it:
   ```
   git add materials.csv && git commit -m "Update material list" && git push origin main
   ```
4. For new items, click **Add the new items to the label page**, then print them on the label page.

The converter reads the row with the **Item #**, **Item Description** and **Manufacturer** headings. Rows with no item # (WIRE, CABLES, ...) are category headings, and it stops at "Additional items used that are not listed above". Keep that layout and it will keep working; the columns can move.

## Printing material QR labels

Open **https://USERNAME.github.io/job-scanner/labels.html** on a computer (Chrome or Edge works best).

1. **Add materials:** search and click **Add**, add a whole category, or type an item # that isn't on the sheet yet. If you do, add it to `materials.csv` too, or the app will flag it as "Not on sheet". Set **×** to print more than one copy.
2. **Where to start:** on a partly used sheet, click the first empty label. The ones before it are left blank.
3. **Print** on Avery **5160** (or 8160) labels. In the print window choose paper **Letter**, scale **100% / Actual size** (not "Fit"), margins **None** or **Default**, and turn off **Headers and footers**.

Print on plain paper first and hold it against a label sheet to check it lines up. After printing, the page offers to clear the list and move the start position past the labels you used, ready for the rest of that sheet. Each QR code holds just the item #, the same as the full label sheet.

## 6. Have emailed files saved to OneDrive automatically (Power Automate)

1. Go to make.powerautomate.com (sign in with your Office 365 account).
2. **Create → Automated cloud flow**. Trigger: **When a new email arrives (V3)** (Office 365 Outlook).
3. In the trigger: Folder = Inbox of the materials mailbox, **Include Attachments = Yes**, **Only with Attachments = Yes**.
   (If the address is a shared mailbox, use **When a new email arrives in a shared mailbox (V2)** instead.)
4. Add step **Apply to each** over *Attachments* → inside it **Create file** (OneDrive for Business):
   Folder = `/Job Material Scans`, File name = *Attachments Name*, File content = *Attachments Content*.
5. Save. Send a test job from a phone and check the file lands in the folder.

Jobs arrive as Excel files (`.xlsx`). A phone that can't share Excel files (some Android phones) sends the same columns as `.csv`. The flow saves either.

The flow only saves jobs sent to the mailbox it watches. If a tech sends a job to someone else, have them **Cc** that mailbox so it's still saved to OneDrive.

## 7. Moving to Azure later

Azure Static Web Apps can deploy straight from this GitHub repo, and can be limited to company Microsoft logins.
The link changes, so: have techs **send all unsent jobs first**, then open the new link and add it to the home screen again.
