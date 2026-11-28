import { dt } from '@/lib/dates';

const VERSES: [string, string][] = [
  ['Each of you should use whatever gift you have received to serve others, as faithful stewards of God’s grace in its various forms.', '1 Peter 4:10'],
  ['Whatever you do, work at it with all your heart, as working for the Lord, not for human masters.', 'Colossians 3:23'],
  ['Serve one another humbly in love.', 'Galatians 5:13'],
  ['God is not unjust; he will not forget your work and the love you have shown him as you have helped his people and continue to help them.', 'Hebrews 6:10'],
  ['For even the Son of Man did not come to be served, but to serve, and to give his life as a ransom for many.', 'Mark 10:45'],
  ['Always give yourselves fully to the work of the Lord, because you know that your labor in the Lord is not in vain.', '1 Corinthians 15:58'],
  ['Let us not become weary in doing good, for at the proper time we will reap a harvest if we do not give up.', 'Galatians 6:9'],
];

/** A thank-you verse for a date. Each date keeps the same verse, and neighbouring dates get different ones. */
export function verseFor(date: string) {
  const n = Math.round(dt(date).getTime() / 864e5);
  return VERSES[(n + 2 * Math.floor(n / 7)) % VERSES.length];
}
