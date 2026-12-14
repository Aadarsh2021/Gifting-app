const PROFANITY_BLOCKLIST = [
  'spam',
  'scam',
  'abuse',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'fraud',
  'nude',
  'sex',
  'porn',
];

export function containsProfanity(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return PROFANITY_BLOCKLIST.some((word) => lower.includes(word.toLowerCase()));
}

export function sanitizeText(text: string, maxLen: number): string {
  return String(text || '').trim().slice(0, maxLen).replace(/\s+/g, ' ');
}
