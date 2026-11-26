import { describe, expect, it } from 'vitest';
import { isModelFreeTierAllowed, VERIFIED_MODEL_REGISTRY } from '../../src/shared/constants/models.js';
import { validateExternalUrl } from '../../src/shared/utilities/url-safety.js';
import {
  containsSensitiveSecretContent,
  maskSecretHint,
  redactSensitiveText,
} from '../../src/shared/utilities/redact.js';
import { sanitizeTextForSpeech } from '../../src/shared/utilities/speech-text.js';

describe('Verified Model Registry & Free-Only Enforcement', () => {
  it('permits verified free-tier models in Free-Only Mode', () => {
    const freeIds = [
      'gemini-3.8-live',
      'gemini-3.8-live-extended-thinking',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.5-transcribe-live',
    ];
    for (const id of freeIds) {
      expect(isModelFreeTierAllowed(id, true)).toEqual({ allowed: true });
    }
  });

  it('blocks paid-only and unknown models when Free-Only Mode is active', () => {
    const carbon = isModelFreeTierAllowed('gemini-4-carbon', true);
    expect(carbon.allowed).toBe(false);
    expect(carbon.reason).toMatch(/Paid Tier/i);

    const argon = isModelFreeTierAllowed('gemini-4-argon', true);
    expect(argon.allowed).toBe(false);

    const unknown = isModelFreeTierAllowed('gpt-paid-unknown', true);
    expect(unknown.allowed).toBe(false);
  });

  it('includes documented metadata on every registry entry', () => {
    for (const m of VERIFIED_MODEL_REGISTRY) {
      expect(m.modelId.length).toBeGreaterThan(3);
      expect(m.lastVerifiedDate).toBe('2026-11-26');
      expect(m.docsUrl.startsWith('https://ai.google.dev/')).toBe(true);
    }
  });
});

describe('URL Safety Validator', () => {
  it('accepts valid http and https URLs and normalizes bare domains', () => {
    expect(validateExternalUrl('https://aistudio.google.com/app/apikey').valid).toBe(true);
    expect(validateExternalUrl('http://localhost:3000').valid).toBe(true);
    const normalized = validateExternalUrl('example.com/docs');
    expect(normalized.valid).toBe(true);
    expect(normalized.normalizedUrl).toBe('https://example.com/docs');
  });

  it('blocks unsafe schemes and malformed inputs', () => {
    expect(validateExternalUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateExternalUrl('file:///C:/Windows/win.ini').valid).toBe(false);
    expect(validateExternalUrl('data:text/html,<script>').valid).toBe(false);
    expect(validateExternalUrl('vbscript:msgbox(1)').valid).toBe(false);
    expect(validateExternalUrl('   ').valid).toBe(false);
    expect(validateExternalUrl("https://evil.com/\nX-Inject: 1").valid).toBe(false);
  });
});

describe('Secret Redaction & Speech Sanitization', () => {
  it('redacts API keys, bearer tokens, and query tokens', () => {
    const raw = 'Error calling https://api.test?key=AIzaSyDummyKey1234567890ABCDEF and access_token=tok_secret_99';
    const redacted = redactSensitiveText(raw);
    expect(redacted).not.toContain('AIzaSyDummyKey1234567890ABCDEF');
    expect(redacted).not.toContain('tok_secret_99');
    expect(redacted).toContain('[REDACTED]');
    expect(maskSecretHint('AIzaSyDummyKey1234567890')).toBe('AIza••••7890');
  });

  it('blocks sensitive credential patterns from memory storage', () => {
    expect(containsSensitiveSecretContent('My key is AIzaSyDummyKey1234567890ABCDEF')).toBe(true);
    expect(containsSensitiveSecretContent('password: supersecret123')).toBe(true);
    expect(containsSensitiveSecretContent('I love Graphic Design and Adobe Illustrator')).toBe(false);
  });

  it('strips code blocks, URLs, and markdown before reading aloud', () => {
    const msg = 'Check this [guide](https://example.com/docs) and `npm run build`:\n```ts\nconst x = 1;\n```\nReady!';
    const speech = sanitizeTextForSpeech(msg);
    expect(speech).toBe('Check this guide and : Ready!');
    expect(speech).not.toContain('https://');
    expect(speech).not.toContain('const x');
  });
});
