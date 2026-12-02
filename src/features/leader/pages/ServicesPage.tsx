import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { clock, dayLabel } from '@/lib/strings';
import { useLeaderData } from '../LeaderContext';

const NEW_SERVICE = { name: 'Sunday Service', day: '0', start: '11:00', end: '', language: '', location: '' };
const NEW_EVENT = { title: '', date: '', time: '19:00', end: '', location: '', description: '', image: '' };
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** What members see on Home: the weekly service times and the church's upcoming events. */
export function ServicesPage() {
  const { data, act, isAdmin } = useLeaderData();
  const [s, setS] = useState(NEW_SERVICE);
  const [e, setE] = useState(NEW_EVENT);
  const services = data.serviceTimes || [];
  const events = data.churchEvents || [];
  const today = new Date().toLocaleDateString('en-CA');
  const addService = async (ev: FormEvent) => { ev.preventDefault(); if (await act({ action: 'saveServiceTime', ...s, day: Number(s.day) }, 'Service time added.')) setS({ ...NEW_SERVICE, day: s.day }); };
  const addEvent = async (ev: FormEvent) => { ev.preventDefault(); if (await act({ action: 'saveEvent', ...e }, 'Event added.')) setE(NEW_EVENT); };
  return (
    <div className="grid gap-6">
      <Card title="Service times" description="Shown on every member’s Home, on the church’s own clock.">
        {isAdmin && (
          <form onSubmit={addService} className="mb-5 grid gap-3 sm:grid-cols-6">
            <div className="sm:col-span-2"><Field label="Name" htmlFor="st-name"><Input id="st-name" required maxLength={60} value={s.name} onChange={(x) => setS({ ...s, name: x.target.value })} /></Field></div>
            <div><Field label="Day" htmlFor="st-day"><Select id="st-day" value={s.day} onChange={(x) => setS({ ...s, day: x.target.value })}>{[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</Select></Field></div>
            <div><Field label="Starts" htmlFor="st-start"><Input id="st-start" type="time" required value={s.start} onChange={(x) => setS({ ...s, start: x.target.value })} /></Field></div>
            <div><Field label="Ends" htmlFor="st-end"><Input id="st-end" type="time" value={s.end} onChange={(x) => setS({ ...s, end: x.target.value })} /></Field></div>
            <div><Field label="Language" htmlFor="st-lang"><Input id="st-lang" maxLength={30} placeholder="Bilingual" value={s.language} onChange={(x) => setS({ ...s, language: x.target.value })} /></Field></div>
            <div className="sm:col-span-6"><Button type="submit" variant="primary">Add service time</Button></div>
          </form>
        )}
        {services.length === 0 ? <Empty>No services posted yet.</Empty> : (
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {services.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 text-gray-700 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-white">{dayLabel(x.day)} · {clock(x.start)}{x.end ? ` – ${clock(x.end)}` : ''}</span> · {x.name}{x.language ? ` · ${x.language}` : ''}</span>
                {isAdmin && <Button variant="link" aria-label={`Remove ${x.name} on ${dayLabel(x.day)} at ${clock(x.start)}`} onClick={() => act({ action: 'removeServiceTime', id: x.id }, 'Service time removed.')}>Remove</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Events" description="Upcoming events appear on Home, soonest first.">
        {isAdmin && (
          <form onSubmit={addEvent} className="mb-5 grid gap-3 sm:grid-cols-6">
            <div className="sm:col-span-3"><Field label="Title" htmlFor="ev-title"><Input id="ev-title" required maxLength={100} value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} /></Field></div>
            <div className="sm:col-span-1"><Field label="Date" htmlFor="ev-date"><Input id="ev-date" type="date" required value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} /></Field></div>
            <div><Field label="Starts" htmlFor="ev-time"><Input id="ev-time" type="time" required value={e.time} onChange={(x) => setE({ ...e, time: x.target.value })} /></Field></div>
            <div><Field label="Ends" htmlFor="ev-end"><Input id="ev-end" type="time" value={e.end} onChange={(x) => setE({ ...e, end: x.target.value })} /></Field></div>
            <div className="sm:col-span-3"><Field label="Location" htmlFor="ev-loc"><Input id="ev-loc" maxLength={120} value={e.location} onChange={(x) => setE({ ...e, location: x.target.value })} /></Field></div>
            <div className="sm:col-span-3"><Field label="Picture link (optional)" htmlFor="ev-img"><Input id="ev-img" type="url" maxLength={500} placeholder="https://" value={e.image} onChange={(x) => setE({ ...e, image: x.target.value })} /></Field></div>
            <div className="sm:col-span-6"><Field label="Details" htmlFor="ev-desc"><Textarea id="ev-desc" maxLength={2000} value={e.description} onChange={(x) => setE({ ...e, description: x.target.value })} /></Field></div>
            <div className="sm:col-span-6"><Button type="submit" variant="primary">Add event</Button></div>
          </form>
        )}
        {events.length === 0 ? <Empty>No events yet.</Empty> : (
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {events.map((x) => (
              <li key={x.id} className={`flex items-center gap-3 py-2.5 text-sm ${x.date < today ? 'opacity-50' : ''}`}>
                <span className="min-w-0 flex-1 text-gray-700 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-white">{x.title}</span> · {day(x.date)} · {clock(x.time)}{x.location ? ` · ${x.location}` : ''}</span>
                {isAdmin && <Button variant="link" aria-label={`Remove ${x.title}`} onClick={() => act({ action: 'removeEvent', id: x.id }, 'Event removed.')}>Remove</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
