/**
 * Shared authentication & credential validation policy for ASTRALIS.
 * Used identically on client forms and Express API routes.
 */

export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;
export const PASSWORD_SUGGESTION_EXAMPLE = 'Astra@2026';

/**
 * Strict email validation:
 * - Single "@" separating local and domain parts
 * - Valid local part without leading/trailing or consecutive dots
 * - Domain with at least one dot, valid host labels, and alphabetic TLD >= 2 chars
 */
export function isValidEmailAddress(rawEmail: string): boolean {
  const email = rawEmail.trim();
  if (!email || email.length > 160 || /\s/.test(email)) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (local.length === 0 || local.length > 64) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;

  if (domain.length < 4 || domain.length > 253) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;

  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,24}$/.test(tld)) return false;

  for (const label of labels) {
    if (label.length === 0 || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
    if (!/^[a-zA-Z0-9-]+$/.test(label)) return false;
  }

  return true;
}

/**
 * Strong password format:
 * - Length between MIN_PASSWORD_LENGTH (6) and MAX_PASSWORD_LENGTH (128)
 * - No spaces
 * - Contains letters (A-Z/a-z), at least one special symbol (e.g., @, #, $, !), and at least one digit (0-9)
 */
export function isStrongPasswordFormat(rawPassword: string): boolean {
  if (!rawPassword || rawPassword.length < MIN_PASSWORD_LENGTH || rawPassword.length > MAX_PASSWORD_LENGTH) {
    return false;
  }
  if (/\s/.test(rawPassword)) return false;
  const hasLetter = /[A-Za-z]/.test(rawPassword);
  const hasNumber = /[0-9]/.test(rawPassword);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(rawPassword);
  return hasLetter && hasNumber && hasSymbol;
}

/**
 * Generates a clean, memorable strong password suggestion in Letters@Numbers format (e.g. Astra@4829).
 * Uses Web Crypto when available for unpredictable numeric suffixes.
 */
export function generateStrongPasswordSuggestion(seedName?: string): string {
  const cleanedWord = (seedName || '')
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^A-Za-z]/g, '')
    .slice(0, 8);
  const baseWord =
    cleanedWord && cleanedWord.length >= 3
      ? cleanedWord.charAt(0).toUpperCase() + cleanedWord.slice(1).toLowerCase()
      : 'Astra';

  let suffix = 2026;
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    suffix = 1000 + (buf[0] % 9000);
  }
  return `${baseWord}@${suffix}`;
}

export function validatePasswordInput(
  rawPassword: string,
  mode: 'register' | 'login' = 'register'
): { valid: boolean; error?: string } {
  if (!rawPassword || rawPassword.trim().length === 0) {
    return { valid: false, error: 'Enter your password to continue.' };
  }
  if (rawPassword.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    };
  }
  if (mode === 'login') {
    return { valid: true };
  }
  if (/\s/.test(rawPassword)) {
    return {
      valid: false,
      error: `Avoid spaces — try a format like ${PASSWORD_SUGGESTION_EXAMPLE}.`,
    };
  }
  if (!isStrongPasswordFormat(rawPassword)) {
    return {
      valid: false,
      error: `Use a stronger format like ${PASSWORD_SUGGESTION_EXAMPLE} (letters, a symbol such as @, and numbers, min ${MIN_PASSWORD_LENGTH} chars).`,
    };
  }
  return { valid: true };
}

export const DISPOSABLE_OR_FAKE_EMAIL_DOMAINS = new Set<string>([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'sharklasers.com',
  'yopmail.com',
  'trashmail.com',
  'throwawaymail.com',
  'maildrop.cc',
  'fakeinbox.com',
  'getnada.com',
  'dispostable.com',
  'mohmal.com',
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'fake.com',
  'invalid.com',
  'localhost',
  'astralis.edu',
]);

export const EMAIL_DOMAIN_TYPO_SUGGESTIONS: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'iclod.com': 'icloud.com',
};

export interface EmailPolicyInspection {
  valid: boolean;
  normalizedEmail: string;
  domain: string;
  reason?: string;
  suggestedEmail?: string;
}

/**
 * Inspects email syntax, detects common provider typos (e.g. gamil.com -> gmail.com),
 * and blocks disposable/throwaway/placeholder domains.
 */
export function inspectEmailAddressPolicy(rawEmail: string): EmailPolicyInspection {
  const trimmed = rawEmail.trim();
  const normalizedEmail = trimmed.toLowerCase();
  if (!trimmed) {
    return {
      valid: false,
      normalizedEmail: '',
      domain: '',
      reason: 'Enter your real email address.',
    };
  }
  if (!isValidEmailAddress(trimmed)) {
    return {
      valid: false,
      normalizedEmail,
      domain: '',
      reason: 'Please enter a valid email address (for example, name@gmail.com).',
    };
  }

  const atIdx = normalizedEmail.indexOf('@');
  const local = normalizedEmail.slice(0, atIdx);
  const domain = normalizedEmail.slice(atIdx + 1);

  const typoTarget = EMAIL_DOMAIN_TYPO_SUGGESTIONS[domain];
  if (typoTarget) {
    const suggestedEmail = `${local}@${typoTarget}`;
    return {
      valid: false,
      normalizedEmail,
      domain,
      suggestedEmail,
      reason: `Possible domain typo ("${domain}"). Did you mean ${suggestedEmail}?`,
    };
  }

  if (DISPOSABLE_OR_FAKE_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      normalizedEmail,
      domain,
      reason: 'Temporary, placeholder, or disposable email domains are not allowed. Use your real Google or institutional email.',
    };
  }

  return {
    valid: true,
    normalizedEmail,
    domain,
  };
}

export function validateAuthCredentials(params: {
  mode: 'register' | 'login';
  displayName?: string;
  email: string;
  password: string;
}): {
  valid: boolean;
  nameError?: string;
  emailError?: string;
  suggestedEmail?: string;
  passwordError?: string;
} {
  let nameError: string | undefined;
  let emailError: string | undefined;
  let suggestedEmail: string | undefined;
  let passwordError: string | undefined;

  if (params.mode === 'register') {
    const cleanName = (params.displayName || '').trim();
    if (cleanName.length < 2) {
      nameError = 'Enter your full learner name (at least 2 characters).';
    } else if (cleanName.length > 80) {
      nameError = 'Learner name must be 80 characters or fewer.';
    }
  }

  if (params.mode === 'register') {
    const emailInspection = inspectEmailAddressPolicy(params.email);
    if (!emailInspection.valid) {
      emailError = emailInspection.reason;
      suggestedEmail = emailInspection.suggestedEmail;
    }
  } else if (!params.email.trim()) {
    emailError = 'Enter your valid email address.';
  } else if (!isValidEmailAddress(params.email)) {
    emailError = 'Please enter a valid email address (for example, name@gmail.com).';
  }

  const pwdCheck = validatePasswordInput(params.password, params.mode);
  if (!pwdCheck.valid) {
    passwordError = pwdCheck.error;
  }

  return {
    valid: !nameError && !emailError && !passwordError,
    nameError,
    emailError,
    suggestedEmail,
    passwordError,
  };
}
