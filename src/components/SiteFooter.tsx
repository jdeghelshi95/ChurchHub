import { Link, useLocation } from 'react-router';

/** The links at the bottom of every page. Full-screen check-in stations leave it off. */
export function SiteFooter() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/station/') || pathname === '/terms' || pathname === '/privacy' || pathname === '/sms') return null;
  return (
    <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pt-2 pb-8 text-xs text-gray-500 print:hidden dark:text-gray-400">
      <span>© {new Date().getFullYear()} ChurchOps · churchops.org</span>
      <Link to="/terms" className="font-medium hover:text-gray-800 hover:underline dark:hover:text-gray-200">Terms and Conditions</Link>
      <Link to="/privacy" className="font-medium hover:text-gray-800 hover:underline dark:hover:text-gray-200">Privacy Policy</Link>
      <Link to="/sms" className="font-medium hover:text-gray-800 hover:underline dark:hover:text-gray-200">Text messages</Link>
    </footer>
  );
}
