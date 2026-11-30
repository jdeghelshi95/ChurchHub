import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { Select, Switch } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { SHIRT_SIZES } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';

/** Collect team shirt sizes: switch picking on or off, see counts, and set anyone's size. */
export function ShirtsPage() {
  const { data, act } = useLeaderData();
  const toast = useToast();
  const { people, shirts, shirtsOff } = data;
  const need = people.filter((p) => !shirts[p.id]);

  const copy = async () => {
    const t = SHIRT_SIZES.map((s) => [s, people.filter((p) => shirts[p.id] === s)] as const)
      .filter(([, l]) => l.length).map(([s, l]) => `${s} (${l.length}): ${l.map((p) => p.name).join(', ')}`).join('\n');
    try { await navigator.clipboard.writeText(t || 'No sizes yet.'); toast('Copied.'); } catch { toast('Copying was blocked by this browser.'); }
  };

  return (
    <>
      <PageHeader title="Team shirts" description={shirtsOff ? 'Volunteers can’t see this right now. Saved sizes are kept.' : 'Volunteers see this on their schedule and pick one size.'} actions={<Badge tone={shirtsOff ? 'y' : 'g'} dot>{shirtsOff ? 'Off' : 'On'}</Badge>} />
      <Card>
        <Switch label="Ask volunteers for their shirt size" description="Volunteers see a size picker on their schedule. Turning it off keeps the sizes already saved."
          checked={!shirtsOff} onChange={(e) => act({ action: 'setShirtsOff', off: !e.target.checked }, e.target.checked ? 'Shirt sizes are on.' : 'Shirt sizes are off.')} />
        <Button className="mt-4" onClick={copy}>Copy list</Button>
      </Card>
      <Card title="Sizes" aside={<span className="text-sm text-gray-500">{people.length - need.length} of {people.length} picked</span>}>
        <div className="grid grid-cols-4 gap-2">
          {SHIRT_SIZES.map((s) => (
            <div key={s} className="rounded-xl bg-gray-50 py-3 text-center dark:bg-white/5">
              <div className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{people.filter((p) => shirts[p.id] === s).length}</div>
              <div className="text-xs text-gray-500">{s}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Still need a size"><p className="text-sm text-gray-700 dark:text-gray-300">{need.map((p) => p.name).join(', ') || 'Everyone has picked.'}</p></Card>
      <Card title="Everyone">
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {people.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm font-medium">{p.name}</span>
              <Select aria-label={`Shirt size for ${p.name}`} className="min-h-9 w-36 py-1.5" value={shirts[p.id] || ''} onChange={(e) => act({ action: 'setPersonShirt', personId: p.id, size: e.target.value }, 'Size saved.')}>
                <option value="">Not picked</option>
                {SHIRT_SIZES.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
