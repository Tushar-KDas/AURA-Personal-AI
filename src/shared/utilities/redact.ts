const SECRET_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /Bearer\s+[A-Za-z0-9._-]{12,}/gi,
  /auth_tokens\/[A-Za-z0-9._-]+/gi,
  /access_token=[^&\s"']+/gi,
  /key=[^&\s"']+/gi,
  /token=[A-Za-z0-9._-]{10,}/gi,
];

export function redactSensitiveText(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, '[REDACTED]');
  }
  return output;
}

export function maskSecretHint(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

const SENSITIVE_MEMORY_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /\b(?:\d[ -]*?){13,19}\b/,
  /(?:password|passwd|pin|cvv|secret\s*key|api\s*key|private\s*key|otp)\s*[:=]/i,
  /\b\d{3}-\d{2}-\d{4}\b/,
];

export function containsSensitiveSecretContent(text: string): boolean {
  return SENSITIVE_MEMORY_PATTERNS.some((re) => re.test(text));
}
