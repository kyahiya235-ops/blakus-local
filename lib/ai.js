// Optional. With ANTHROPIC_API_KEY, Claude can write the texts. Without it, or when it fails, the free templates are used.
export async function askClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(40000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim() || null;
  } catch {
    return null;
  }
}
