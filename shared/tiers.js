// Church Hub subscriptions. Each church picks one when it signs up; the owner page can change it.
// The API and the web app both use this list.
export const TIERS = [
  { id: 'base', name: 'Base', price: 100, blurb: 'For smaller churches getting their teams organized.' },
  { id: 'medium', name: 'Medium', price: 200, blurb: 'For growing churches with several ministries.' },
  { id: 'large', name: 'Large', price: 350, blurb: 'For large churches with many teams and services.' },
];
export const tierOf = (id) => TIERS.find((t) => t.id === id) || TIERS[0];
