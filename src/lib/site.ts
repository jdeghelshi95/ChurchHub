/**
 * Who runs this Church Hub site, for the Terms, the Privacy Policy and the sign-in screens.
 * Set VITE_CHURCH_NAME and VITE_CHURCH_CONTACT (an email address or phone number) in Vercel's
 * environment variables; until then the pages say "the church".
 */
const env = import.meta.env as Record<string, string | undefined>;
export const site = {
  church: env.VITE_CHURCH_NAME?.trim() || '',
  contact: env.VITE_CHURCH_CONTACT?.trim() || '',
  /** When the Terms and Privacy Policy last changed. */
  updated: 'November 29, 2026',
};
/** The church's name, or "the church" when it hasn't been set. */
export const churchName = (capital = false) => site.church || (capital ? 'The church' : 'the church');
