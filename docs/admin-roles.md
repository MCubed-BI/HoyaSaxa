# Add admins (HoyaSaxa)

Admin, Board, and Alum are enforced in `src/proxy.ts` (Next.js request gate) and in the write APIs. UI hide is not enough.

## How a session becomes Admin / Board / Alum

1. **Admin** — `ga_session` staff cookie. Usernames come from the coach gate (`COACH_USERNAME`, default `Hoyas`) plus the Admin list. Seeded Admin usernames: **Lars**, **Sgarlata**, **Mike**, **Michael**, **Michael Kasten**, **HeadCoach**. They can see everything and post Brothers / Board. **Only HeadCoach** can post From Your Headcoach / From Sgarlata / coach messages (`HeadCoach` / `Sgar35`, hashed on `staff_roles.password_hash`).
2. **Board** — `hoya_alum_session` with `role=board` (preview username `Board`, or any name in `HOYA_BOARD_USERNAMES` that is **not** on the Admin list). They can see/post locker and portal content except Sgarlata / coach compose. Middleware returns **403** on those compose POSTs.
3. **Alum** — claim/login `hoya_alum_session` with `role=alum`. They can edit their own record (`/me`, `POST /api/alumni/update`), post Brothers on For You (`POST /api/locker/feed`), and search the directory. A successful claim or alumni login sets **Verified Hoya**.

Platform overlay for Coders 1–5 (`src/lib/platform-roles.ts`): feed section keys `brothers` | `board` | `sgarlata` (`newsflash` → `board`), photo columns, and badge stubs that never expose donor `$`. See [CODERS.md](CODERS.md).

Resolution order: env lists (`HOYA_ADMIN_USERNAMES` / `HOYA_OWNER_USERNAMES` / `HOYA_COACH_USERNAMES` / `HOYA_BOARD_USERNAMES` / `HOYA_ALUM_USERNAMES`) then `staff_roles` in Neon (username or email). Admin wins if a name is on both Admin and Board lists.

## Alum / Parent CRM

On an Admin or Board staff open of `/alumni/[id]`, the **CRM** panel shows:

1. **Blast history** — every text and email blast that listed this person as a recipient (`text_blast_recipients` / `email_blast_recipients`), plus push when that channel is wired (`push_blast_recipients`).
2. **Donation calls** — log each manual fundraising call with a timestamp and note. The panel shows a running count.
3. **Staff notes** — free-form CRM notes that do not increment the call count.

APIs: `GET /api/admin/crm/[id]`, `POST|DELETE /api/admin/crm/[id]/notes` (owner / coach / board).

## Add a Development admin (People)

**Preferred (Admin UI):**

1. Sign in as Admin → **People**.
2. Role → **Development**. Enter first/last name plus a **username** and **password** (min 8 characters).
3. Add person. That creates the roster row (`person_kind=development`), writes `staff_roles` with `role=admin` and a password hash, and links `alumni_id`.
4. They sign in at `/login` (Admin tab) with that username and password and receive a full-admin `ga_session` (same staff tools as coach/env admins).

Changing an existing person to Development from the People list or athlete profile prompts for username/password and grants the same admin login.

## Add an Admin

**Preferred (env, same pattern as coach):**

1. Vercel → Project → Settings → Environment Variables.
2. Set `HOYA_ADMIN_USERNAMES` to a comma-separated list (a **non-empty** value replaces the seed list). Always include people who should stay Admin.
   ```
   HOYA_ADMIN_USERNAMES=Lars,Sgarlata,Mike,Michael,Michael Kasten,NewAdmin
   ```
   `HOYA_OWNER_USERNAMES` is still honored and merged onto the Admin list. `COACH_USERNAME` is always Admin.
3. Redeploy so the new env is live. They sign in at `/login` (or `/home/login`) with the shared `COACH_PASSWORD`.

**Or (database):**

```sql
INSERT INTO staff_roles (username, role)
VALUES ('NewAdmin', 'owner')
ON CONFLICT DO NOTHING;
```

`role` may be `owner`, `admin` (treated as owner), `coach`, or `board`. Unique on `lower(username)`. The app seeds the Admin names (including **HeadCoach**) into `staff_roles` on first portal table ensure.

Do not put an Admin username only in `HOYA_BOARD_USERNAMES` — Admin precedence will still win if they are also on the Admin/owner list.

## HeadCoach account (From Your Headcoach)

The **HeadCoach** login is a full admin with a unique password. It is auto-provisioned on the first portal table ensure (any request that touches `staff_roles` / coach messages) and again when `HeadCoach` signs in:

- Username: `HeadCoach`
- Password: `Sgar35` (override with `HOYA_HEAD_COACH_PASSWORD`)
- Stored as `staff_roles.role=admin` plus a scrypt `password_hash` (`hashAlumniPassword`)

Only this account can POST to:

- For You **From Your Headcoach** (`section=sgarlata` via `POST /api/feed/posts`)
- Official messages channel `POST /api/messages/channels/sgarlata/posts`
- Legacy coach notes `POST /api/portal/coach-messages`

Other admins, board, and alumni can still read those spots. HeadCoach keeps the rest of admin access (directory, blast, People, etc.).

## Add a Board user (no Sgarlata compose)

**Preferred (Admin UI, persisted in Neon):**

1. Sign in as Admin (`/login` Admin login, or a seeded Admin session).
2. Open the alumnus in Directory → athlete profile, or go to `/admin`.
3. Toggle **Board member**. That writes `staff_roles` (`alumni_id` + `role=board`).
4. Board Mode is Alum capabilities plus **Message from the Board** (`board` feed section). From Your Headcoach stays **HeadCoach** only. The grant applies on the next page load (platform role overlay). Admin accounts cannot be demoted here.

Env preview still works: set `HOYA_BOARD_USERNAMES=Board,Pat` (names that are **not** Admins). They share `COACH_PASSWORD` unless `HOYA_BOARD_PASSWORD` is set. Compose paths stay blocked in proxy + `POST /api/messages/channels/sgarlata/posts` + `POST /api/portal/coach-messages`.
