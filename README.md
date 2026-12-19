# Dollar @ 50: invitation website

Two folders:

- `docs/` is the website. Upload this folder to any web host.
- `backend/Code.gs` is the reservation desk. It saves each reservation to a Google Sheet and emails the guest their e-invite from your Gmail.

Until the two are connected, the site runs in **preview mode**: the form shows a sample e-invite but saves nothing and sends no email.

## Go live in four steps (about 15 minutes)

### 1. Create the guest list and the reservation desk

1. Go to sheets.google.com and create a blank spreadsheet. Name it `Dollar at 50 guest list`.
2. In the menu choose **Extensions > Apps Script**.
3. Delete whatever is in the editor and paste in everything from `backend/Code.gs`. Save.
4. In the toolbar pick the function **setup** and press **Run**. Google asks for permission to edit the sheet and send email as you. Allow it.
5. Press **Deploy > New deployment**. Type: **Web app**. Execute as: **Me**. Who has access: **Anyone**. Press **Deploy**.
6. Copy the **Web app URL** (it ends in `/exec`).

### 2. Connect the website

Open `docs/js/config.js` and paste the Web app URL between the quotes:

```js
endpoint: "https://script.google.com/macros/s/XXXX/exec",
```

### 3. Put the website online

The quickest free route: go to app.netlify.com/drop and drag the whole `docs` folder onto the page. You get a public link in under a minute. You can rename it (for example `dollarat50.netlify.app`) under Site settings, or attach your own domain.

Any other host works too (Vercel, GitHub Pages, cPanel). The site is plain files with no build step.

### 4. Tell the reservation desk where the site lives

1. Back in Apps Script, set the first setting to your public link, with no slash at the end:
   ```js
   var SITE_URL = 'https://dollarat50.netlify.app';
   ```
2. Save, then **Deploy > Manage deployments > pencil icon > Version: New version > Deploy**. The Web app URL stays the same.

This lets the email include the invite card image and each guest's personal "Open my e-invite" link.

### Test it

Open your public link, reserve with your own email, and check that a row appears in the sheet and the email arrives.

## What to know

- **Daily email limit.** A free Gmail account can send to about 100 recipients a day through Apps Script; Google Workspace accounts get about 1,500. When the limit is hit, reservations are still saved, the guest still sees and can save their e-invite on the page, and the email is marked `PENDING` and sent automatically by the hourly retry once Google resets the limit. If you expect more than 100 reservations a day, use a Workspace account.
- **One reservation per email address.** A guest who submits twice gets their original code back, not a second row.
- **Closing reservations.** Set `MAX_TOTAL_SEATS` in `Code.gs` to a number to stop taking reservations when that many seats are gone (redeploy as in step 4.2).
- **Seats per booking** is capped at 4. Change the buttons in `docs/index.html` and `MAX_SEATS_PER_BOOKING` together if you want a different cap.
- **Calendar end time.** The flyer gives only a start time, so calendar entries run 1:00 PM to 9:00 PM. Change `eventEnd` in `config.js` if you want a different end.
- **Link preview on WhatsApp.** For the preview image to show, change `og:image` in `docs/index.html` to the full address, for example `https://dollarat50.netlify.app/assets/img/og.jpg`.

## Files

```
docs/index.html        the page
docs/css/              styles and fonts
docs/js/config.js      the one setting you edit
docs/js/app.js         page behaviour, form and e-invite rendering
docs/assets/img/       portraits and the invite card
docs/assets/video/     behind-the-scenes loop
backend/Code.gs        Google Apps Script
```
