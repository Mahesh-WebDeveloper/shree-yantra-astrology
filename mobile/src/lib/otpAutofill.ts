export function normalizeOtpDigits(text: string): string {
  return text.normalize('NFKC').replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x0966));
}

export function otpFromSms(text: string, length: number): string | null {
  if (!Number.isInteger(length) || length < 4 || length > 8) return null;
  const message = normalizeOtpDigits(text);
  const digits = `([0-9]{${length}})`;
  const label = '(?:one[- ]time (?:password|code)|verification code|otp|ओटीपी|कोड)';
  const after = message.match(new RegExp(label + '(?:\\s+(?:is|है))?[\\s:#=–-]*' + digits + '(?![0-9a-z])', 'i'));
  if (after) return after[1];
  const before = message.match(new RegExp('(?:^|[^0-9a-z])' + digits + '\\s+(?:is\\s+)?(?:your\\s+|आपका\\s+)?' + label, 'i'));
  if (before) return before[1];
  const candidates = message.match(new RegExp('\\b[0-9]{' + length + '}\\b', 'g'));
  return candidates?.length === 1 ? candidates[0] : null;
}
