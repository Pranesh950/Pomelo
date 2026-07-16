function cleanJsonString(raw: string): string {
  let s = raw.trim();

  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  const jsonMatch = s.match(/\{[\s\S]*\}/);
  if (jsonMatch) s = jsonMatch[0];

  s = s.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

  s = s.replace(/,\s*([}\]])/g, "$1");

  s = s.replace(/:\s*'([^']*?)'/g, ': "$1"');

  s = s.replace(/:\s*(X%|XB|XM|X[mdr])\b/g, ': "$1"');

  let inString = false;
  let lastChar: string | null = null;
  for (let i = s.length - 1; i >= 0; i--) {
    const ch = s[i];
    if (ch === '"' && (i === 0 || s[i - 1] !== '\\')) inString = !inString;
    if (!inString && (ch === '}' || ch === ']')) {
      lastChar = ch;
    } else if (!inString && lastChar && (ch === ',' || ch === '{' || ch === '[')) {
      break;
    }
  }

  return s;
}

export function extractJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {}

  const cleaned = cleanJsonString(text);

  try {
    return JSON.parse(cleaned);
  } catch {}

  let attempt = cleaned;
  const closeBrace = cleaned.split("{").length - 1 - (cleaned.split("}").length - 1);
  const closeBracket = cleaned.split("[").length - 1 - (cleaned.split("]").length - 1);
  for (let i = 0; i < closeBrace; i++) attempt += "}";
  for (let i = 0; i < closeBracket; i++) attempt += "]";

  try {
    return JSON.parse(attempt);
  } catch {}

  const fixed = attempt.replace(/(\{|,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');

  try {
    return JSON.parse(fixed);
  } catch {
    throw new Error(`Failed to parse JSON from LLM output. First 200 chars: ${cleaned.substring(0, 200)}`);
  }
}
