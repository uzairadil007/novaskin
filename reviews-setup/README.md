# Automatic reviews + admin panel (about 10 minutes, free)

Everyone can post a review on the page and it shows straight away. You can remove any review from `/admin.html`.
This uses Supabase (free plan, no card needed).

## 1. Create the database
1. Go to https://supabase.com, sign up, click **New project**. Name it "novaskin", choose a database password (save it) and a region near Pakistan (e.g. Singapore or Mumbai).
2. When it is ready, open **SQL Editor → New query**, paste everything from `supabase.sql`, click **Run**.

## 2. Create your admin login
1. **Authentication → Users → Add user → Create new user**. Enter your email and a strong password. Tick "Auto Confirm User".
2. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up" (so nobody else can make an account).

## 3. Send two values to Claude
**Project Settings → API**: copy the **Project URL** and the **anon public** key (the anon key is meant to be public; never send the `service_role` key). Claude puts them into `index.html` and `admin.html` and tests it.

## Using it
- Open `https://novaskinofficial.com/admin.html`, log in, and press **Remove** next to any review. It disappears from the website straight away.
- Every review also still arrives by email.

## Things to know
- Reviews are not checked before they appear. Look at the admin page regularly and remove anything abusive, false or making medical promises.
- Each visitor can post 3 reviews per 10 minutes, and 60 reviews per hour overall.
- Reviews are not verified purchases, so there is no "Verified buyer" tick.
- The free Supabase plan pauses a project after a week with no activity; if reviews stop loading, open the project in Supabase and press Restore.
