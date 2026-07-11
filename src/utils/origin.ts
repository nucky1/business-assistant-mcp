export function originMatches(origin: string, allowedOrigins: string[]): boolean {
  if (allowedOrigins.length === 0) return true;
  return allowedOrigins.some(allowed => {
    if (allowed === origin) return true;
    if (!allowed.startsWith('*.')) return false;
    try {
      return new URL(origin).hostname.endsWith(allowed.slice(1));
    } catch {
      return false;
    }
  });
}
