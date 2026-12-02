import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';

export type TeamRequest = { personId: string; name: string; team: string; label: string; at: string; roles?: { id: string; label: string }[] };

/**
 * Volunteers asking to join a team. The leader chooses the person's role on the team (or types their part, for
 * the Band) and approves, or declines. Shows nothing when there are no requests.
 */
export function TeamRequests({ requests, onDecide }: { requests?: TeamRequest[]; onDecide: (r: TeamRequest, approve: boolean, role: string) => void }) {
  const [roles, setRoles] = useState<Record<string, string>>({});
  if (!requests?.length) return null;
  return (
    <Card title="Team requests" aside={<span className="text-sm text-gray-500">{requests.length}</span>} description="Volunteers who asked to join a team. Choose their role and approve; they can then be scheduled.">
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {requests.map((r) => {
          const key = r.personId + r.team;
          const role = roles[key] || '';
          const pick = (v: string) => setRoles({ ...roles, [key]: v });
          return (
            <li key={key} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-40 flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-xs text-gray-500">Wants to join <b>{r.label}</b> · asked {new Date(r.at).toLocaleDateString()}</p>
              </div>
              {r.roles?.length ? (
                <Select aria-label={`Role for ${r.name} on ${r.label}`} className="min-h-9 w-44 py-1.5" value={role} onChange={(e) => pick(e.target.value)}>
                  <option value="">Choose their role…</option>
                  {r.roles.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </Select>
              ) : (
                <Input aria-label={`Part for ${r.name}`} className="min-h-9 w-44 py-1.5" placeholder="Part (Vocals, Keys…)" maxLength={40} value={role} onChange={(e) => pick(e.target.value)} />
              )}
              <Button size="sm" variant="primary" disabled={!!r.roles?.length && !role} onClick={() => onDecide(r, true, role)}>Approve</Button>
              <Button size="sm" variant="ghost" onClick={() => onDecide(r, false, '')}>Decline</Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
