import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export type TeamRequest = { personId: string; name: string; team: string; label: string; at: string };

/** Volunteers asking to join a team, for its leader to approve or decline. Shows nothing when there are none. */
export function TeamRequests({ requests, onDecide }: { requests?: TeamRequest[]; onDecide: (r: TeamRequest, approve: boolean) => void }) {
  if (!requests?.length) return null;
  return (
    <Card title="Team requests" aside={<span className="text-sm text-gray-500">{requests.length}</span>} description="Volunteers who asked to join a team. Approve to add them; they can then be scheduled.">
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {requests.map((r) => (
          <li key={r.personId + r.team} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-gray-500">Wants to join <b>{r.label}</b> · asked {new Date(r.at).toLocaleDateString()}</p>
            </div>
            <Button size="sm" variant="primary" onClick={() => onDecide(r, true)}>Approve</Button>
            <Button size="sm" variant="ghost" onClick={() => onDecide(r, false)}>Decline</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
