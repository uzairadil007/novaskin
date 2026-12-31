# Automatic reviews — set-up (about 5 minutes)

1. Go to https://sheets.google.com and create a new blank sheet. Name it "Nova Skin reviews".
2. In the sheet: **Extensions → Apps Script**. Delete the sample code, paste in everything from `Code.gs`, click **Save**.
3. Click **Deploy → New deployment → Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click Deploy and allow the permissions.
4. Copy the **Web app URL** (it ends in `/exec`) and send it to Claude, or paste it into `reviewsApi: ''` in `index.html`.
5. Test: submit a review on the website. A new row appears in the sheet's "Reviews" tab and the review shows on the page.

## Running it day to day
- **Status = approved** → shown on the website. **held** → not shown (the Flags column says why: language, health claim, link or number, duplicate, too many at once). **hidden** → taken down.
- To publish a held review, change its Status to `approved`. To remove any review, change it to `hidden`. Changes show on the site within a minute.
- Every review also still arrives by email, as before.

## Things to know
- Reviews of every star rating are shown. Hiding low ratings would mislead shoppers.
- Reviews are not verified purchases (the site cannot tell). They show without a "Verified buyer" tick.
- If you edit the script later, use **Deploy → Manage deployments → Edit → New version** so the URL stays the same.
