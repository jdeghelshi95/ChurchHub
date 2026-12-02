import { useState } from 'react';
import { Card, Empty } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { useLeaderData } from '../LeaderContext';
import { TONE_DOT } from './FollowUpPage';

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
const STEPS = ['baptism', 'encounter', 'leadership_class'] as const;
const STEP_NAME = { baptism: 'Baptism', encounter: 'Encounter', leadership_class: 'Leadership Class', serve: 'Serve', lead: 'Lead a cell' };
/** A small labelled icon: what someone is at the church. */
const ICONS = {
  admin: ['🛡️', 'Admin'], supervisor: ['🧭', 'Supervisor'], pastor: ['✝️', 'Pastor'], finance_admin: ['💰', 'Finance Admin'], cell: ['🏠', 'Cell leader'], serving: ['🙌', 'Serving on a team'],
} as const;

/** Everyone at the church in one list: who they are, how often they come, where they are on the growth path. */
export function DirectoryPage() {
  const { data, act } = useLeaderData();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const c = data.care, g = data.growth;
  if (!c || !g) return <Empty>Only an admin can see the directory.</Empty>;
  const lastOf = (p: (typeof data.people)[number]) => p.last ?? p.name.split(' ').slice(1).join(' ');
  const iconsOf = (p: (typeof data.people)[number]) => [
    p.access === 'admin' ? 'admin' : p.access ? 'supervisor' : '', ...(data.extraRoles?.[p.id] || []), g.cellLeaders.includes(p.id) ? 'cell' : '', g.serving.includes(p.id) ? 'serving' : '',
  ].filter(Boolean) as (keyof typeof ICONS)[];
  const stepsDone = (id: string) => [...STEPS.map((k) => g.marks[id]?.[k]?.status === 'completed'), g.serving.includes(id), g.cellLeaders.includes(id)];
  const people = data.people
    .filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((p) => {
      const s = c.standing[p.id];
      return show === 'all' || (show === 'follow' ? s && s.state !== 'ok' : show === 'serving' ? g.serving.includes(p.id) : show === 'notserving' ? !g.serving.includes(p.id) : s?.tone === show);
    })
    .sort((a, b) => lastOf(a).localeCompare(lastOf(b)) || a.name.localeCompare(b.name));
  return (
    <Card title="Member directory" description={`${data.people.length} people. The dot shows attendance over the last ${c.rules.weeks} weeks: green ${c.rules.green}% or more, yellow ${c.rules.yellow}% or more, red below that.`}
      aside={<div className="flex flex-wrap gap-2">
        <Select className="w-44" aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)}>
          <option value="all">Everyone</option><option value="follow">Needs follow-up</option><option value="green">Green attendance</option><option value="yellow">Yellow attendance</option><option value="red">Red attendance</option><option value="serving">Serving</option><option value="notserving">Not serving yet</option>
        </Select>
        <Input className="w-52" type="search" placeholder="Search by name" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>}>
      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">{Object.values(ICONS).map(([icon, label]) => <span key={label}><span aria-hidden="true">{icon}</span> {label}</span>)}</p>
      <div className="-mx-4 overflow-x-auto sm:-mx-6">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-white/10">
          <thead>
            <tr>{['Name', 'Roles', 'Attendance', 'Status', 'Last attended', 'Growth path', 'Expected at'].map((h) => <th key={h} scope="col" className="px-3 py-3 text-left text-sm font-semibold whitespace-nowrap text-gray-900 first:pl-4 sm:first:pl-6 dark:text-white">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-white/5">
            {people.map((p) => {
              const s = c.standing[p.id];
              const done = stepsDone(p.id);
              const expected = c.expected[p.id] || [];
              return (
                <tr key={p.id}>
                  <td className="py-3 pr-3 pl-4 text-sm whitespace-nowrap sm:pl-6">
                    <p className="font-medium text-gray-900 dark:text-white">{lastOf(p) ? `${lastOf(p)}, ${p.first ?? p.name.split(' ')[0]}` : p.name}</p>
                    {p.phone && <p className="text-xs text-gray-500 dark:text-gray-400">{p.phone}</p>}
                  </td>
                  <td className="px-3 py-3 text-base whitespace-nowrap">{iconsOf(p).map((k) => <span key={k} role="img" aria-label={ICONS[k][1]} title={ICONS[k][1]} className="mr-1">{ICONS[k][0]}</span>)}</td>
                  <td className="px-3 py-3 text-sm whitespace-nowrap text-gray-700 dark:text-gray-300">
                    <span className="inline-flex items-center gap-2"><span className={cn('size-3 rounded-full', TONE_DOT[s?.tone || ''])} role="img" aria-label={s?.tone ? `${s.tone} attendance` : 'No attendance yet'} />{s?.percent == null ? '—' : `${s.percent}%`}</span>
                  </td>
                  <td className="px-3 py-3 text-sm whitespace-nowrap">
                    {!s || s.state === 'ok' ? <span className="text-gray-500 dark:text-gray-400">—</span> : (
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', s.state === 'absent' ? 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300')}>{s.state === 'absent' ? 'Absent' : 'Watch'} · {s.missed} missed</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-sm whitespace-nowrap text-gray-700 dark:text-gray-300">{day(s?.last || '')}</td>
                  <td className="px-3 py-3">
                    <span className="inline-flex items-center gap-1" role="img" aria-label={`${done.filter(Boolean).length} of 5 growth steps completed`}>
                      {Object.values(STEP_NAME).map((label, i) => <span key={label} title={`${label}: ${done[i] ? 'completed' : 'not yet'}`} className={cn('size-3 rounded-full', done[i] ? 'bg-accent-600' : 'bg-gray-200 dark:bg-white/15')} />)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <Select className="w-40" aria-label={`Services ${p.name} is expected at`} value={expected.length === 1 ? expected[0] : 'all'}
                      onChange={(e) => act({ action: 'setExpected', personId: p.id, kinds: e.target.value === 'all' ? [] : [e.target.value] }, `Saved for ${p.name}.`)}>
                      <option value="all">Every service</option><option value="sunday">Sundays only</option><option value="midweek">Midweek only</option>
                    </Select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
