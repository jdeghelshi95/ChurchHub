import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { useKids } from '../KidsContext';

/** Lessons, videos and documents for each room. Teachers and leaders can add and remove them. */
export function MaterialsPage() {
  const { data, act, canTeach } = useKids();
  const { rooms, materials } = data;
  const blank = { roomId: rooms[0]?.id || '', title: '', url: '', note: '' };
  const [m, setM] = useState(blank);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'addMaterial', ...m }, 'Material added.')) setM({ ...blank, roomId: m.roomId });
  };
  return (
    <>
      <PageHeader title="Teaching material" description="Lessons and resources for each room." />
      {canTeach && (
        <Card title="Add teaching material">
          <form className="grid gap-3" onSubmit={add}>
            <Select aria-label="Room" value={m.roomId} onChange={(e) => setM({ ...m, roomId: e.target.value })}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
            <Input aria-label="Title" placeholder="Title, like Week 3: David and Goliath" maxLength={100} value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} />
            <Input aria-label="Link" placeholder="YouTube link or a link to a document (https://)" value={m.url} onChange={(e) => setM({ ...m, url: e.target.value })} />
            <Textarea aria-label="Notes" placeholder="Lesson notes, supply list or steps (optional)" maxLength={2000} value={m.note} onChange={(e) => setM({ ...m, note: e.target.value })} />
            <Button variant="primary" type="submit" className="justify-self-start">Add material</Button>
          </form>
        </Card>
      )}
      {rooms.map((r) => (
        <Card key={r.id} title={r.name}>
          <div className="grid gap-4">
            {(materials[r.id] || []).map((x) => (
              <article key={x.id} className="grid gap-2 border-t border-gray-100 pt-4 first:border-0 first:pt-0 dark:border-white/5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{x.title}</h3>
                  {canTeach && <ConfirmButton variant="link" className="text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removeMaterial', roomId: r.id, id: x.id }, 'Removed.')}>Remove</ConfirmButton>}
                </div>
                {x.video && <iframe className="aspect-video w-full rounded-xl bg-black" src={`https://www.youtube-nocookie.com/embed/${x.video}`} title={x.title} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
                {x.link && <a href={x.link} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-accent-600 hover:underline">Open document</a>}
                {x.note && <p className="text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">{x.note}</p>}
              </article>
            ))}
            {!materials[r.id]?.length && <Empty>No material for this room yet.</Empty>}
          </div>
        </Card>
      ))}
    </>
  );
}
