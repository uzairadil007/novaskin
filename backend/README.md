# Nova Skin back end: reviews (Google Sheet) and creators + orders (Supabase)

Two separate pieces, both free. After you finish each, send Claude the values asked for, and they get added to the site.

---
## A. Reviews in a Google Sheet (about 5 minutes)

1. Create a blank Google Sheet (name it "Nova Skin reviews").
2. **Extensions → Apps Script.** Delete the sample code, paste in everything from `reviews-google-sheet/Code.gs`, click **Save**.
3. **Deploy → New deployment → Web app.** Execute as **Me**, who has access **Anyone**. Deploy, allow the permissions.
4. Copy the **Web app URL** (ends in `/exec`) and send it to Claude. Also send the link of the Sheet itself if you want a "Reviews sheet" button in the admin panel.

**How it behaves**
- 4 and 5 star reviews go live on the website by themselves.
- 1, 2 and 3 star reviews are **held** (not shown). Read them, then change their Status to `approved` to publish.
- Any review with a link/phone number, bad language, a health claim ("cure", "PCOS", "doctor"...), a duplicate, or a burst of more than 20 an hour is also held. The Flags column says why.

**Your controls (columns in the sheet)**
| Column | What to type |
|---|---|
| Status | `approved` = shown, `held` = waiting, `hidden` = taken down (dropdown) |
| Where | `home` = Reviews section on the home page (default). A product id (`p1` `p2` `p5` `p6` `p7` `p8`) = inside that product's window. Both: `home,p5` |
| Show from | empty = now, or a date like `2027-01-20` to publish from that day |

Changes show on the site within a minute. Updating the script later: **Deploy → Manage deployments → Edit → New version** (the URL stays the same).

---
## B. Creators, orders and bonus (Supabase, about 15 minutes)

1. Sign up at https://supabase.com and create a project (region near Pakistan: Singapore or Mumbai).
2. **SQL Editor → New query.** Open `supabase/schema.sql`, change `YOUR_ADMIN_EMAIL` near the bottom to the email you will log in with, paste it all, click **Run**. It also adds your 28 current creator codes.
3. **Authentication → Users → Add user → Create new user**: your admin email + a strong password, tick "Auto confirm". Do the same for each creator who should have a panel (their email + a password you send them).
4. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up".
5. **Project Settings → API**: send Claude the **Project URL** and the **anon public** key. (Never send the `service_role` key.)
6. Log in at `/admin.html`: open **Creators leaderboard**, press **Edit** on each creator to set their **bonus %** and **login email** (or use "Set the same bonus % for everyone").

**What happens**
- Every order on the site is also saved to the database (the email / WhatsApp message still arrives as before).
- If the order used a creator's code or link, it is linked to that creator. It shows as **pending** with an estimated bonus.
- In `/admin.html → Orders` you **Approve** or **Reject** each order. Approving fixes the creator's bonus (their % x the goods value: items after discounts, without delivery) at their rate on that day.
- The creator logs in at `/creator.html` and sees: Approved bonus, Awaiting approval, Paid, and each order with its status. After you approve, their order shows "Approved ✓" and a banner tells them on their next visit.
- Press **Mark paid** on the leaderboard after you send a creator their money.
- The leaderboard ranks creators by approved bonus earned.

**Good to know**
- Creators never see customer names, phones or addresses.
- Test orders (placed from anywhere other than the live site) are marked TEST, hidden by default and never counted.
- WhatsApp orders are saved the moment the customer taps the button, even if they never press send. Check the order actually reached you before approving.
- The bonus % is yours to decide. Until you set it, every creator's % is 0.
- Each visitor can place at most 10 orders per 10 minutes (spam brake).
- The free Supabase plan pauses a project after a week with no activity. If the panels stop loading, open the project and press Restore.
- Customer details are stored in your Supabase project: keep the admin password strong and private.
- Going live means publishing `index.html`, `admin.html` and `creator.html` together.

---

## Update: half stars, photos, per-product reviews, review moderation in the admin panel

**You must redeploy the Google script once for this (the site keeps working in the old way until you do).**

1. Open your Google Sheet → Extensions → Apps Script. Replace everything in the script with the new `backend/reviews-google-sheet/Code.gs`, then Save.
2. Deploy → Manage deployments → pencil (Edit) → Version: **New version** → Deploy. Approve the new permissions when asked (Google Drive, for saving photos, and connecting to an external service, to check your admin login).
3. Your sheet gets three new columns on its own: **Photos**, **Show photos**, **ID**.

How it now works
- Customers can give half stars (3.5, 4.5…). 4 stars and above go live automatically; below 4 waits for you.
- Customers can add up to 3 photos. Photos are saved in your Drive folder "Nova Skin review photos" and stay **hidden until you switch them on** (admin panel → Reviews → Show photos, or set **Show photos** = `yes` in the sheet).
- **Where** column now means: `all` (home page and the product's window), `site` (home page only), `product` (product window only). Old values `home` and `pNN` are read as `all` and `product`.
- Every product window shows its own reviews, so someone looking at Acne Removal Face Wash sees only that product's reviews.
- In `admin.html` the new **Reviews** tab lets you approve, hide, show photos and choose where each review appears, from your phone.
