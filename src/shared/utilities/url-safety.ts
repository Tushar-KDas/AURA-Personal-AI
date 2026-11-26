export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
}

const BLOCKED_SCHEMES = new Set([
  'javascript:',
  'data:',
  'file:',
  'vbscript:',
  'blob:',
  'about:',
  'ms-msdt:',
  'shell:',
  'cmd:',
]);

export function validateExternalUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL cannot be empty.' };
  }

  // Reject control characters or whitespace inside URL
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return { valid: false, reason: 'URL contains invalid control characters.' };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return { valid: false, reason: `Unsafe URL scheme "${scheme}" is blocked.` };
    }
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        reason: `Only http:// and https:// URLs are permitted (got "${parsed.protocol}").`,
      };
    }
    if (!parsed.hostname || parsed.hostname.length > 253) {
      return { valid: false, reason: 'Invalid hostname in URL.' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, reason: 'Malformed URL.' };
  }
}
