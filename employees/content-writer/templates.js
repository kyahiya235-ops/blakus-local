// The free way to write: good sentence patterns, no invented facts.
export const SERVICES = [
  { match: /our (new )?service|new service|presence|place check/i, name: 'the New Place Check', what: 'we look up a new café the way a guest would: on the map, on the web and by its opening hours', gain: 'the owner gets a short list of what is missing', step: 'search for your own place on a phone that has never been there' },
  { match: /launch calendar|calendar/i, name: 'the Launch Calendar', what: 'we plan one idea per day around Latvian holidays and the weather', gain: 'the owner does not start every morning with an empty page', step: 'write down the next holiday and decide today if you are open' },
  { match: /our (agency|company|team)|blakus/i, name: 'Blakus Local', what: 'we help new cafés, bakeries and restaurants in Latvia with their first weeks of marketing', gain: 'the owner has more time for the kitchen and the guests', step: 'write down the three things that every guest should know about your place' },
];
const cap = (s) => s.replace(/^"?\p{L}/u, (c) => c.toUpperCase());
// "how to choose coffee beans" reads better in quotes
const quote = (t) => (/^(how|why|what|when|where|who|which)\b/i.test(t) ? `"${t}"` : t);

// Each pattern gives [headline, text]. s = one of our services.
const FOR_SERVICE = [
  (s) => [`You opened a café. Can guests find it?`, `Opening day takes all your energy, and marketing waits.\n\nThat is why we made ${s.name}: ${s.what}. In the end ${s.gain}.\n\nTry it yourself first: ${s.step}. What did you notice?`],
  (s) => [s.name === 'Blakus Local' ? 'Hello, we are Blakus Local' : `New at Blakus Local: ${s.name}`, `What it is: ${s.what}.\n\nWhat you get: ${s.gain}.\n\nWho it is for: owners of cafés, bakeries and restaurants that have just opened in Latvia.\n\nWrite to us if you want to be one of the first.`],
  (s) => [`A five-minute job for a new café owner`, `Before you pay anyone for marketing, do this: ${s.step}.\n\nIf you do not like what you see, ${s.name} can help. With it, ${s.what}.\n\nTell us in the comments what surprised you.`],
  (s) => [`Three questions before your first ad`, `1. Can a guest find your door?\n2. Can a guest see when you are open?\n3. Can a guest read your menu on a phone?\n\nIf one answer is no, start there. ${cap(s.name)} is made for this step: ${s.what}.\n\nWhich question is the hardest for you?`],
  (s) => [`Small place, small budget, clear first step`, `A new café does not need a big campaign. It needs the basics to be right.\n\nWith ${s.name}, ${s.what}. So ${s.gain}.\n\nSend this to a friend who is about to open.`],
  (s) => [`Why we start with the basics`, `A beautiful post does not help if the guest stands in front of a closed door.\n\nSo ${s.name} comes first: ${s.what}.\n\nYour first step today: ${s.step}.`],
];
const FOR_TOPIC = [
  (t) => [`Let us talk about ${t}`, `If you run a new café, bakery or restaurant, ${t} may not be first on your list today. It is still worth ten quiet minutes.\n\nStart with one question: what would a guest who has never met you want to know about it?\n\nWrite the answer in one sentence. That sentence is your next post.`],
  (t) => [`${cap(t)}: three questions to ask yourself`, `1. What do guests ask us about it?\n2. What can we show in one honest photo?\n3. What do we want them to do next?\n\nAnswer these before you post. Which one is the hardest?`],
  (t) => [`One small step this week: ${t}`, `Big plans get lost on a busy day. Small steps get done.\n\nPick one thing about ${t} that you can finish before closing time. Tell your team. Then tell your guests.\n\nWhat will your step be?`],
  (t) => [`What guests notice about ${t}`, `Guests do not see your plans. They see the door, the menu and the person behind the counter.\n\nLook at ${t} from their side of the counter and write down the first thing you notice.\n\nShare it with us in the comments.`],
  (t) => [`A simple way to post about ${t}`, `Use three short parts:\n\n- what it is\n- why it matters to your guest\n- what to do next\n\nNo big words needed. Try it with ${t} and read it out loud before you post.`],
  (t) => [`Ask your guests about ${t}`, `You do not have to guess. Ask three guests today what they think about ${t}.\n\nWrite down their exact words. They are often clearer than ours.\n\nWhat did they say?`],
];
export const TAGS = '\n\n#newcafe #latvia #smallbusiness';
export const MAX_POSTS = FOR_TOPIC.length;
export const MAX_TEXTS = { post: MAX_POSTS, slogan: 6, ad: 3, email: 1, article: 1 }; // different texts without AI

export function writePost(topic, platform, i) {
  const service = SERVICES.find((s) => s.match.test(topic));
  const list = service ? FOR_SERVICE : FOR_TOPIC;
  const [head, text] = list[i % list.length](service || quote(topic));
  if (platform === 'X') { // X is short: the headline and one clear line
    const long = `${head}\n\n${service ? `${cap(service.name)}: ${service.what}.` : text.split('\n\n').at(-1)}`;
    return { head, text: long.length <= 280 ? long : head };
  }
  if (platform === 'TikTok') return { head, text: `Video idea: ${head}\n\nSay: ${text.replace(/\n+/g, ' ')}\n\nShow: your door, your counter, one plate.` };
  return { head, text: `${head}\n\n${text}${platform === 'Instagram' ? TAGS : ''}` };
}

export function writeOther(kind, words, i) {
  const s = SERVICES.find((x) => x.match.test(words));
  const topic = quote(words);
  if (kind === 'ad') {
    const heads = s ? ['Just opened a café?', 'Can guests find you?', 'Your first weeks, planned'] : [`${cap(topic)}`, `New: ${topic}`, `Ask us about ${topic}`];
    return `**Headline:** ${heads[i % 3]}\n**Text:** ${s ? `${cap(s.name)}: ${s.what}.` : `For cafés, bakeries and restaurants that have just opened. Find out more about ${topic}.`}\n**Button:** ${['Learn more', 'Write to us', 'See how it works'][i % 3]}`;
  }
  if (kind === 'slogan') return s ? ['Next door, and easy to find.', 'You cook. We tell the neighbours.', 'New place? Good neighbours know.', 'First the door, then the ads.', 'Small places, clear words.', 'Be found by the next street.'][i % 6]
    : [`${cap(topic)}, just next door.`, `${cap(topic)}. Come and see.`, `Say hello to ${topic}.`, `${cap(topic)}, made simple.`, `Today is a good day for ${topic}.`, `${cap(topic)}, in plain words.`][i % 6];
  if (kind === 'email') return `**Subject:** ${s ? 'A first check for your new place' : `A short note about ${topic}`}\n\nHello,\n\n${s ? `congratulations on your new place. We are Blakus Local, and we work only with cafés, bakeries and restaurants that have just opened. With ${s.name}, ${s.what}. In the end ${s.gain}.` : `we would like to tell you about ${topic}. We work with cafés, bakeries and restaurants that have just opened, so we keep it short and practical.`}\n\nWould you like to know more? Just answer this email.\n\nKind regards,\nBlakus Local`;
  const t = s ? s.name : topic;
  return `## ${cap(t)}: a short guide for new cafés\n\n${s ? `${cap(t)} is simple: ${s.what}. In the end ${s.gain}.` : `This guide looks at ${t} from the side of a small place that has just opened.`}\n\n### Why it matters in the first weeks\nIn the first weeks every guest is new. Nobody knows your door, your hours or your menu. Clear information helps more than clever words.\n\n### How to start\n1. ${s ? cap(s.step) : `Write down what your guests ask about ${t}`}.\n2. Choose one thing to fix before closing time.\n3. Tell your guests about it in one short post.\n\n### What to avoid\nDo not promise what you cannot prove. Do not post private data of guests or staff.\n\n### Next step\nTalk about it with your team this week and choose one person who takes care of it.`;
}
