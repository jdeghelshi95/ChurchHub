/** The logo: HUB as the body of a house under a roof with a cross in the gable, and CHURCH beneath. */
export function Logo({ className = 'w-52' }: { className?: string }) {
  return (
    <svg className={`${className} h-auto text-gray-900 dark:text-white`} viewBox="-14 -26 268 270" role="img" aria-label="Church Hub">
      <path d="M-6 68 120 -14l126 82" fill="none" className="stroke-accent-600 dark:stroke-accent-400" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M120 14v40M107 27h26" fill="none" className="stroke-accent-600 dark:stroke-accent-400" strokeWidth="8" strokeLinecap="round" />
      <text x="120" y="182" textAnchor="middle" textLength="218" lengthAdjust="spacingAndGlyphs" fill="currentColor" style={{ font: "800 160px Inter, sans-serif", letterSpacing: '-.04em' }}>HUB</text>
      <text x="13" y="234" textLength="214" lengthAdjust="spacing" fill="currentColor" style={{ font: '600 44px Inter, sans-serif' }}>CHURCH</text>
    </svg>
  );
}
