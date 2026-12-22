// Roberts, Offer Maker: turns the map check of a lead into a personal offer. Never sent by itself.
import { countOf, newestFirst } from '../../lib/read-task.js';
import { Blocked } from '../../lib/blocked.js';

const STEPS = {
  'not on the map': 'Put your place on the map, with the right door and the right name.',
  'no website': 'Make one simple page with your menu, address and hours, and link it on the map.',
  'no opening hours': 'Add your opening hours to the map, so nobody stands in front of a closed door.',
};

export function offerText(lead) {
  const check = lead.Notes.split('Map check: ')[1] || '';
  const gaps = check.split(', ').filter((g) => STEPS[g]);
  const seen = gaps.includes('not on the map')
    ? `We searched for "${lead.Name}" on OpenStreetMap and did not find it under this name. Maybe you use another name for guests.`
    : gaps.length ? `We found "${lead.Name}" on OpenStreetMap. Two things help a guest most there: a website and opening hours. Yours has ${gaps.join(' and ')} yet.`
      : `We found "${lead.Name}" on OpenStreetMap with a website and opening hours. That is a good start.`;
  const steps = [...gaps.map((g) => STEPS[g]), 'Plan one post for each day of your first two weeks.', 'Write the first three posts, ready for you to check.'].slice(0, 4);
  return `Hello,\n\ncongratulations on your new company in ${lead.Place}. We are Blakus Local. We help new cafés, bakeries and restaurants with their first weeks of marketing.\n\n${seen}\n\nThis is what we suggest:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nWould you like to see the first draft? You decide what is used.\n\nKind regards,\nBlakus Local`;
}

export default async function work(task, { state, today }) {
  const text = newestFirst(task['Task Description']);
  if (!/offer|proposal|pitch/i.test(text)) throw new Blocked('I only write offers for leads.', 'a task like "Draft offers for 3 checked leads".');
  const leads = state.records.filter((r) => r.Type === 'Lead');
  const named = leads.filter((l) => text.includes(l['Record ID']) || (l.Name.length > 3 && text.toLowerCase().includes(l.Name.toLowerCase())));
  let list = named;
  if (named.some((l) => !l.Notes.includes('Map check'))) throw new Blocked(`"${named.find((l) => !l.Notes.includes('Map check')).Name}" has no presence check yet.`, 'a task for the Presence Checker first.');
  if (!named.length) {
    const other = text.match(/\boffers?\s+(?:to|for)\s+["“]?(\p{Lu}[^"”\n.,]*)/u);
    if (other) throw new Blocked(`"${other[1].trim()}" is not in our list of leads.`, 'a name from Reports > Leads. The Opening Scout can find new ones.');
    list = leads.filter((l) => l.Status === 'Checked').slice(-Math.min(countOf(text, 'offers?|leads?|proposals?') ?? 3, 10));
  }
  if (!list.length) throw new Blocked('There is no checked lead without an offer.', 'new leads from the Opening Scout and a check by the Presence Checker.');

  const offers = list.map((l) => ({ lead: l, text: offerText(l) }));
  return {
    title: `${offers.length} offer draft${offers.length === 1 ? '' : 's'}`,
    body: ['# Offer drafts', 'Drafts only. Nothing was sent. A person decides if and how to contact a company.', '', ...offers.flatMap((o) => [`## ${o.lead.Name}, ${o.lead.Place}`, `Lead ${o.lead['Record ID']}, [source](${o.lead.Source})`, '', o.text, ''])].join('\n'),
    kpis: { offers_drafted: offers.length },
    records: offers.map((o) => ({ Type: 'Offer', Name: 'Offer for ' + o.lead.Name, Company: o.lead.Name, Place: o.lead.Place, Source: o.lead.Source, Status: 'Draft', Notes: o.text, Key: `Offer ${o.lead['Record ID']} ${today}` })), // one offer per lead and day
    updates: list.map((l) => ({ id: l['Record ID'], fields: { Status: 'Offer drafted' } })),
  };
}
