// The rules for every draft. One line = one rule.
const LIMITS = { X: 280, Instagram: 2200, TikTok: 2200, LinkedIn: 3000, Facebook: 5000 };

export function problemsOf(text, platform = '', others = []) {
  const problems = [];
  const max = LIMITS[platform];
  if (max && text.length > max) problems.push(`too long for ${platform} (${text.length} of ${max} characters)`);
  if (text.trim().length < 40) problems.push('too short to be useful');
  if (/\b(guarantee[ds]?|100 ?%|number one|no\. ?1|#1|the best|cheapest|risk[- ]free)\b/i.test(text)) problems.push('makes a promise that we cannot prove');
  if (/\(email removed\)|[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(text)) problems.push('contains an email address');
  if (/\(phone removed\)|(?:\+371[\s-]?)?(?<![/=])\b(?!20\d\d[\s-]?20\d\d|[26]\d00-\d\d00\b)[26]\d{3}[\s-]?\d{4}\b/.test(text)) problems.push('contains a phone number');
  if (/\[[^\]]*\](?!\()|\{\{?|\bTODO\b|\bXXX\b|lorem ipsum/i.test(text)) problems.push('has an empty place that nobody filled in');
  if (/!{2,}|\b[A-ZĀČĒĢĪĶĻŅŠŪŽ]{6,}\b/.test(text)) problems.push('shouts (many capitals or exclamation marks)');
  if (platform && others.some((o) => o.trim() === text.trim())) problems.push(`is the same as another ${platform} draft`);
  return problems;
}
