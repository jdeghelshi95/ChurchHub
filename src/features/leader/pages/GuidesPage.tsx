import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { GroupTag } from '@/components/RoleTag';
import { GuideCard } from '@/components/GuideCard';
import { GROUPS, groupLabel } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';

const BLANK = { group: GROUPS[0], title: '', url: '', note: '' };

/** How-to guides for each role. Admins can add and remove them. */
export function GuidesPage() {
  const { data, isAdmin, act } = useLeaderData();
  const [draft, setDraft] = useState(BLANK);
  const set = (k: keyof typeof BLANK) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });

  const add = async (e: FormEvent) => {
    e.preventDefault();
    // Keep what was typed if saving fails, so it isn't lost.
    if (await act({ action: 'addGuide', ...draft }, 'Guide added.')) setDraft({ ...BLANK, group: draft.group });
  };

  return (
    <>
      <PageHeader title="Guides" description="Videos and written steps for each role. Volunteers only see guides for their own roles." />
      {isAdmin && (
        <Card title="Add a guide" description="Use a Public or Unlisted YouTube video, because Private videos won’t play here.">
          <form className="grid gap-3" onSubmit={add}>
            <Select aria-label="Role" value={draft.group} onChange={set('group')}>{GROUPS.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}</Select>
            <Input aria-label="Title" placeholder="Title, like Setting up the soundboard" maxLength={100} value={draft.title} onChange={set('title')} />
            <Input aria-label="YouTube link" placeholder="YouTube link" value={draft.url} onChange={set('url')} />
            <Textarea aria-label="Written steps" placeholder="Written steps (optional)" maxLength={2000} value={draft.note} onChange={set('note')} />
            <Button variant="primary" type="submit" className="justify-self-start">Add guide</Button>
          </form>
        </Card>
      )}
      {GROUPS.map((g) => (
        <Card key={g} title={<GroupTag group={g} className="text-sm" />}>
          <div className="grid gap-4">
            {(data.guides[g] || []).map((x) => (
              <GuideCard key={x.id} guide={x} onRemove={isAdmin ? () => act({ action: 'removeGuide', group: g, id: x.id }, 'Guide removed.') : undefined} />
            ))}
            {!data.guides[g]?.length && <Empty>No guide for this role yet.</Empty>}
          </div>
        </Card>
      ))}
    </>
  );
}
