# Schedule

Vercel Cron starts `/api/daily` once a day at 14:00 UTC. That is 16:00 in Rīga in winter and 17:00 in summer. On the free plan it can start up to one hour late.

The employees work one after another, because each one uses the result of the one before:

1. Opening Scout: `find-leads`
2. Presence Checker: `check-presence`
3. Calendar Planner: `plan-calendar`
4. Content Writer: `write-texts`
5. Offer Maker: `draft-offers`
6. Quality Guard: `check-drafts`
7. Results Analyst: `report-results`
8. Project Manager: `daily-check`
9. Daily email

At about 21:00 in Rīga a timer in Apps Script looks if the email of today was sent. If not, it sends the report and says who did not run.

The daily work runs only once per day. A task from the Boss starts at once, at any time.
