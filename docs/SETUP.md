# Put Blakus Local online

Do the parts in this order. Never send a password or a secret in a chat.

## A. Secrets on your computer (already done once)

`npm run secrets` made strong secrets in the file `.env` in this folder. Open `.env` with Notepad when you need to copy one. Never upload this file.

`npm run password` makes a new password for the website and shows it one time. It needs the Google Sheet (part B). On the website, **Forgot password?** does the same with a code in the Gmail inbox.

## B. Google Sheet

Use the Google account of Yahya. Make a **new** Sheet. Do not use the old "Marketing Agency Ledger".

1. Open https://sheets.new and name it `Blakus Local`.
2. Click **Extensions > Apps Script**.
   - Do you see "Sorry, unable to open the file"? This happens when many Google accounts are open in one browser. Then click **Extensions > Macros > Record macro > Save** in the Sheet. This makes the script project. Open it from https://script.google.com/home.
3. Delete the text in the window. Open `apps-script/Code.gs` from this folder, copy everything, paste it.
4. Press **Save** (the disk). Then press the wheel (**Project Settings**), tick **Show "appsscript.json"**, go back to the editor and replace the text of `appsscript.json` with our file `apps-script/appsscript.json`. It sets the time of Riga. Save again.
5. Next to "Debug", choose the function **setup**. Press **Run**.
6. Google asks for permission. "Google hasn't verified this app" is normal, because it is your own script. Press **Advanced > Go to ... (unsafe)**, tick all boxes and press **Continue** or **Allow**. The script asks for four things: open this one Sheet, send email as you, see your email address, and run on a timer. It cannot open your other files or read your Gmail.
   - Do you see "Page not found" instead of the permission window? Open the script in a private window (Ctrl+Shift+N), sign in only with the account of Yahya, and press **Run** there.
7. Go back to the Sheet. You now see the tabs Ledger, Outputs, Chat and Records.
8. In Apps Script press **Deploy > New deployment**. Press the wheel and choose **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Press **Deploy** and copy the link that ends with `/exec`.
9. In `.env`, put this link after `SHEET_WEBHOOK_URL=`.
10. In Apps Script press the wheel on the left (**Project Settings**). At the bottom, under **Script properties**, copy the value of `WEBHOOK_SECRET`. Put it in `.env` after `WEBHOOK_SECRET=`.
11. In the Sheet press **Share > General access > Anyone with the link > Viewer**. Copy the link and put it in `.env` after `SHEET_URL=`.

After every later change in `Code.gs`: **Deploy > Manage deployments > pencil > Version: New version > Deploy**. Without this the old code keeps running.

Test it: `npm run dev`, then open http://localhost:3000. Now the website uses the real Sheet.

## C. GitHub

Make a **new** repository. The old repository `marketing-agency` has the documents of another student in its history.

1. Log in to GitHub with the account of Yahya. Open https://github.com/new, name it `blakus-local`, and press **Create repository**. Do not add a README there.
2. Copy the link of the new repository. It ends with `.git`.
3. Open PowerShell in this folder and run these lines one by one. Every commit shows a name and an email to everyone. GitHub gives you a private address for this in **Settings > Emails** (it ends with `users.noreply.github.com`).

```powershell
git config user.name "Yahya Khan"
```
```powershell
git config user.email "PRIVATE-ADDRESS-FROM-GITHUB"
```
```powershell
git add .
```
```powershell
git commit -m "Blakus Local, first version"
```
```powershell
git branch -M main
```
```powershell
git remote add origin LINK-OF-THE-REPOSITORY
```
```powershell
git push -u origin main
```

4. Open the repository in the browser. Check that there is **no** file `.env`.

After every later change: `git add .`, then `git commit -m "What changed"`, then `git push`. Vercel puts the new version online by itself.

## D. Vercel

1. Open https://vercel.com/new and press **Import** next to `blakus-local`.
2. Open **Environment Variables**. Copy each name and value from `.env`: BOSS_USERNAME, BOSS_EMAIL, BOSS_PASSWORD, SESSION_SECRET, SHEET_WEBHOOK_URL, WEBHOOK_SECRET, CRON_SECRET, SHEET_URL.
3. Press **Deploy**.
4. Open **Settings > Deployment Protection** and check that visitors do not need a Vercel login for the production link.
5. Open the link in a private window. You must see the login page of Blakus Local, not the login of Vercel.

After every change of an environment variable: **Deployments > ... > Redeploy**.

## E. Start the daily emails

No email is sent before this step.

1. In the new Sheet: **Extensions > Apps Script**. Choose the function **startEmails** and press **Run**.
2. From now on one report comes every day after the daily work. If the website did not send it, a timer in the Sheet sends it after 21:00.

## F. Turn off the old agency email

The old "Marketing Agency" still sends an email every day. In the old Sheet: **Extensions > Apps Script > Triggers (clock) > ... > Delete trigger**.
