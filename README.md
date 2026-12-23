# Blakus Local

A marketing agency for newly opened cafés, bakeries and restaurants in Latvia. One Project Manager and seven AI employees do the daily work. The Boss sees and controls everything on one website.

Course project "Design, Deploy & Manage an Autonomous AI Agency" by Yahya Khan. Lecturer: Amit Joshi.

## The team

| Employee | Work |
|---|---|
| Ilze, Project Manager | Checks the others, passes on tasks, answers the Boss, starts the email |
| Juris, Opening Scout | Finds newly registered places in the company register |
| Anna, Presence Checker | Checks map, website and opening hours |
| Kārlis, Calendar Planner | Plans content from holidays and the weather |
| Elīna, Content Writer | Writes drafts of posts and other texts |
| Roberts, Offer Maker | Writes a personal offer for each checked lead |
| Dace, Quality Guard | Checks every draft against the rules |
| Oskars, Results Analyst | Counts and reports the results |

Each employee has a folder in `employees/` with `ROLE.md` (who), `routines/.../SKILL.md` (steps) and `work.js` (code). The format follows [ai-employees](https://github.com/markfulton/ai-employees). The roles, texts and code are new.

## How it works

1. The Boss gives a task on the website or in the chat. It is saved in the Google Sheet as **Queued**.
2. The server gives it to the employee: **In Progress**.
3. The employee does the work and saves a document and its KPIs: **Completed**. If something is missing: **Blocked**, with the reason.
4. Once a day all seven work one after another. Then the Project Manager checks them and the email goes out.

The employees work with rules, templates and free public data. No AI key is needed. If `ANTHROPIC_API_KEY` is set, Claude can write the posts. If that fails, the templates are used.

## The four bridges

| Bridge | Where |
|---|---|
| Sheets | `lib/sheet.js` and `apps-script/Code.gs` |
| Email | `lib/email.js` and `sendReport()` in `apps-script/Code.gs` |
| Dashboard | `api/state.js` and `dashboard/`. The live 3D office on Home is `dashboard/office.js`, drawn with three.js (MIT License) |
| Chat | `lib/chat.js` and `api/chat.js` |

All numbers are counted in one file: `lib/numbers.js`.

## Data sources

| Source | Used for | Licence |
|---|---|---|
| [Latvian company register](https://data.gov.lv/dati/dataset/uz) | new companies | CC0 |
| [OpenStreetMap search](https://nominatim.openstreetmap.org) | presence check | ODbL, © OpenStreetMap contributors |
| [Nager.Date](https://date.nager.at) | holidays | free public API |
| [Open-Meteo](https://open-meteo.com) | weather | CC BY 4.0 |

## Try it on your computer

You need Node.js 22 or newer.

```
npm install
npm test                        the automatic tests
npm run sources                 checks the public data sources
npm run run -- --pretend        one practice day with a pretend Sheet
npm run dev                     the website on http://localhost:3000
npm run password                makes a new password for the website
```

Without a Sheet in `.env`, the website on your computer uses a pretend Sheet (login: boss / practice). The online website never does.

With the real Sheet in `.env`, `npm run run` does the daily work and writes the results to `data/out/`.

## Setup and hosting

Follow `docs/SETUP.md`: Google Sheet, GitHub, Vercel, start of the daily emails.

| Environment variable | What it is |
|---|---|
| `BOSS_USERNAME`, `BOSS_EMAIL` | the two names that work for the login |
| `BOSS_PASSWORD` | the first password. After "Forgot password?" or `npm run password` the new one counts |
| `SESSION_SECRET` | signs the login cookie, 32 characters or more |
| `SHEET_WEBHOOK_URL` | the link of the Apps Script web app |
| `WEBHOOK_SECRET` | the password between the server and the Sheet |
| `CRON_SECRET` | protects the daily start |
| `SHEET_URL` | the link to the Google Sheet |
| `ANTHROPIC_API_KEY` | optional |

## Limits

- The company register shows that a company exists, not that its café is open.
- The scout takes the newest companies first, 3 per day. After some weeks the leads are older companies. When no new one is left, the task is Blocked and says so.
- The presence check looks only at OpenStreetMap. A place can use another name there.
- Without an AI key the texts come from templates, in English: up to 6 posts or slogans, 3 ads, 1 email or 1 article per task.
- The employees make drafts only. A person sends and posts.
- Emails and phone numbers in texts are removed before saving, because the Sheet is public.
- The chat knows the topics listed under "What can you do?". For other questions it says that it did not understand.
