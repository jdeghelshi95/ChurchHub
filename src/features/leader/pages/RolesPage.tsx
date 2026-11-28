import { useState } from 'react';
import { Card, PageHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { GroupTag } from '@/components/RoleTag';
import { GROUPS, groupLabel } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';

/** A grid of everyone and every role. Ticking a box adds or removes that role. */
export function RolesPage() {
  const { data, actQuiet } = useLeaderData();
  const [q, setQ] = useState('');
  // Ticks show straight away; each save runs in the background and the grid refreshes when the last one finishes.
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const rows = data.people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  const toggle = (personId: string, group: string, on: boolean) => {
    const k = personId + '|' + group;
    setLocal((l) => ({ ...l, [k]: on }));
    actQuiet(on ? { action: 'setWeekdays', personId, group, bits: '1111' } : { action: 'removeRole', personId, group })
      .catch(() => setLocal((l) => ({ ...l, [k]: !on })))
      .finally(() => setLocal((l) => { const { [k]: _, ...rest } = l; return rest; }));
  };

  return (
    <>
      <PageHeader title="Roles" description="Tap a box to add or remove a role. It saves right away. New roles start with every day checked, and you can change days under Volunteers. Someone on upcoming dates in a role has to be moved off before that role can be removed." />
      <Card>
        <Input placeholder="Search names" aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="-mx-4 mt-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-white py-2 pr-3 pl-4 text-left text-xs text-gray-500 sm:pl-6 dark:bg-gray-900">Name</th>
                {GROUPS.map((g) => <th key={g} className="px-2 py-2"><GroupTag group={g} /></th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="sticky left-0 z-10 bg-white py-2 pr-3 pl-4 font-medium whitespace-nowrap sm:pl-6 dark:bg-gray-900">{p.name}</td>
                  {GROUPS.map((g) => {
                    const k = p.id + '|' + g;
                    return (
                      <td key={g} className="px-2 py-2 text-center">
                        <input type="checkbox" className="size-5 accent-indigo-600" aria-label={`${groupLabel(g)}: ${p.name}`} checked={local[k] ?? !!p.roles[g]} onChange={(e) => toggle(p.id, g, e.target.checked)} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
