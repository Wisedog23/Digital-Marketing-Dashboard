# Capy HQ

A dashboard for business owners and freelancers: a client content planner plus personal tools (planner, focus timer, SOP library), hosted on Netlify with Supabase as the database.

| Role | What they can do |
| --- | --- |
| Super admin | Everything an admin can do, plus add and remove admins and post announcements to admins or users. Can switch to "View as" admin or user. |
| Admin | See every client calendar, create calendars, add and remove users, choose each user's calendars, post announcements to users. |
| User | Work on the calendars they're given: edit posts, upload designs, share the client link for approval. Users also get their own dashboard, day planner, Pomodoro focus timer and SOP library (links saved in folders). Admins and super admins don't get these personal tools. |
| Client | Open the client link, then view, comment and approve posts. |

Announcements run as a scrolling banner above the app: red when any is urgent, yellow otherwise.

Personal data (planner items, focus sessions, SOP folders and links) is private to each person through row-level security.

The capybara artwork in `web/capy/` is the owner's own sticker set.

## Layout

- `web/` is the site Netlify serves (`index.html`, `app.js`, `styles.css`, `config.js`).
- `supabase/migrations/` holds the database changes for roles, invites and announcements.
- `netlify.toml` tells Netlify to publish the `web` folder.

## Deploy

- **Netlify:** drag the `web` folder onto the project's Deploys page, or connect this repository in Netlify (it publishes `web/` automatically).
- **Supabase:** migrations are already applied to the `content-calendar` project. For a new project, run the SQL files in `supabase/migrations/` in order in the SQL Editor.

`web/config.js` holds the Supabase project URL and its publishable key. That key is meant to be public; the data is protected by row-level security in the database.

The super admin code is stored only as a hash in the database. Keep the code itself out of this repository.
