import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { staffApi } from '../kidsApi';
import { careLabel, timeOf, type Care } from '../types';

/**
 * A teacher asks for a child's parent (a diaper change, or anything else), staff tell the parent,
 * and mark it done once it's handled. after runs once each step saves, to refresh the screen.
 */
export function CareControls({ kidId, care, diapers, after }: { kidId: string; care: Care | null | undefined; diapers?: boolean; after: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const send = async (body: { action: string } & Record<string, unknown>, done: string) => {
    setBusy(true);
    try { await staffApi({ ...body, kidId }); toast(done); after(); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };

  if (care) {
    return (
      <div className="grid gap-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-600/20 dark:bg-amber-400/10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="y" dot>{careLabel(care)}</Badge>
          <span className="text-xs text-amber-900 dark:text-amber-200">Asked {timeOf(care.at)} by {care.by}{care.notified ? ` · parent told ${timeOf(care.notified)}` : ''}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {!care.notified && <Button size="sm" variant="primary" disabled={busy} onClick={() => send({ action: 'careNotify' }, 'The parent has been messaged and sees an alert on their page.')}>Contact parent</Button>}
          <Button size="sm" disabled={busy} onClick={() => send({ action: 'careDone' }, 'Marked done.')}>Done</Button>
        </div>
      </div>
    );
  }
  if (asking) {
    return (
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send({ action: 'careRequest', kind: 'parent', note }, 'Request added.').then(() => { setAsking(false); setNote(''); }); }}>
        <Input aria-label="What the parent is needed for" placeholder="What for? Like: not feeling well" maxLength={120} autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" size="sm" variant="primary" disabled={busy}>Ask</Button>
        <Button size="sm" onClick={() => setAsking(false)}>Cancel</Button>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={diapers ? 'primary' : 'secondary'} disabled={busy} onClick={() => send({ action: 'careRequest', kind: 'diaper' }, 'Diaper change requested.')}>Needs diaper change</Button>
      <Button size="sm" disabled={busy} onClick={() => setAsking(true)}>Needs parent</Button>
    </div>
  );
}
