/**
 * Details for the Terms, the Privacy Policy and the footer. Church Hub provides the site; "your church" is
 * the church each person belongs to. VITE_CHURCH_CONTACT (an email address or phone number for Church Hub)
 * can be set in Vercel's environment variables; until then the pages point people to their church's leaders.
 */
const env = import.meta.env as Record<string, string | undefined>;
export const site = {
  contact: env.VITE_CHURCH_CONTACT?.trim() || '',
  /** When the Terms and Privacy Policy last changed. */
  updated: 'November 29, 2026',
};
