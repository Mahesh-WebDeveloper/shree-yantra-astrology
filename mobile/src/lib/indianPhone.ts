export const isIndianMobile = (value: string) => /^[6-9]\d{9}$/.test(value);

/** Phone Number Hint may return a local number, an E.164 number or a formatted number. */
export function normalizeIndianMobile(value?: string | null): string | null {
  const compact = value?.trim().replace(/[\s().-]/g, '') || '';
  const match = /^(?:\+91|0091|91|0)?([6-9]\d{9})$/.exec(compact);
  return match?.[1] || null;
}
