// Everything about the agency in one place: name, time zone, statuses, the 8 employees.
export const AGENCY = 'Blakus Local';
export const TIME_ZONE = 'Europe/Riga';
export const STATUSES = ['Queued', 'In Progress', 'Blocked', 'Completed'];
export const PRIORITIES = ['High', 'Medium', 'Low'];
export const PLATFORMS = ['LinkedIn', 'Facebook', 'Instagram', 'TikTok', 'X'];
export const DAILY = 'Daily schedule'; // "Assigned By" for the daily work
export const BOSS = 'Boss';

// kpis: the name in the Sheet -> the words people read.
// aliases: other words the Boss may use for this employee.
// daily: the task this employee gets every day.
export const EMPLOYEES = [
  { id: 'project-manager', name: 'Ilze', title: 'Project Manager', does: 'Checks the seven others, passes on tasks, reports to the Boss.',
    aliases: ['project manager', 'manager', 'chief of staff', 'pm'],
    kpis: { employees_checked: 'Employees checked', problems_found: 'Problems found', tasks_passed_on: 'Tasks passed on' },
    daily: 'Check the work of the seven employees and write the daily summary' },
  { id: 'opening-scout', name: 'Juris', title: 'Opening Scout', does: 'Finds newly registered cafés, bakeries and restaurants.',
    aliases: ['opening scout', 'scout', 'sales team', 'sales', 'lead finder', 'lead generator', 'leads team'],
    kpis: { leads_found: 'Leads found', companies_read: 'Companies read' },
    daily: 'Find 3 new leads in the company register' },
  { id: 'presence-checker', name: 'Anna', title: 'Presence Checker', does: 'Checks if guests can find a place on the map, its website and its hours.',
    aliases: ['presence checker', 'checker', 'map checker', 'online presence'],
    kpis: { places_checked: 'Places checked', gaps_found: 'Gaps found' },
    daily: 'Check the online presence of 3 new leads' },
  { id: 'calendar-planner', name: 'Kārlis', title: 'Calendar Planner', does: 'Plans what to post and when, from holidays and the weather.',
    aliases: ['calendar planner', 'planner', 'campaign planner'],
    kpis: { ideas_planned: 'Ideas planned', days_covered: 'Days covered' },
    daily: 'Plan content ideas for the next 7 days' },
  { id: 'content-writer', name: 'Elīna', title: 'Content Writer', does: 'Writes drafts of posts, ads, emails and short articles.',
    aliases: ['content writer', 'writer', 'copywriter', 'content team', 'social media manager', 'social media'],
    kpis: { texts_written: 'Texts written', posts_drafted: 'Posts drafted' },
    daily: 'Write up to 3 posts from the newest calendar' },
  { id: 'offer-maker', name: 'Roberts', title: 'Offer Maker', does: 'Turns the check of a new café into a personal offer draft.',
    aliases: ['offer maker', 'offers', 'proposal writer', 'offer team'],
    kpis: { offers_drafted: 'Offers drafted' },
    daily: 'Draft offers for 3 checked leads' },
  { id: 'quality-guard', name: 'Dace', title: 'Quality Guard', does: 'Checks every draft against the agency rules.',
    aliases: ['quality guard', 'quality checker', 'reviewer', 'qa'],
    kpis: { drafts_checked: 'Drafts checked', drafts_passed: 'Drafts passed', problems_flagged: 'Problems flagged' },
    daily: 'Check all drafts that are not checked yet' },
  { id: 'results-analyst', name: 'Oskars', title: 'Results Analyst', does: 'Counts the results and explains them in plain words.',
    aliases: ['results analyst', 'analyst', 'data analyst', 'reporting'],
    kpis: { reports_made: 'Reports made', numbers_counted: 'Numbers counted' },
    daily: 'Report the results of today and this week' },
];
export const PM = EMPLOYEES[0];
export const SPECIALISTS = EMPLOYEES.slice(1);
export const byId = (id) => EMPLOYEES.find((e) => e.id === id);
export const byTitle = (title) => EMPLOYEES.find((e) => e.title === title);
