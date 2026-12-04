import { NameFields } from '@/components/ui/NameFields';
import { signOutEverywhere } from '@/lib/session';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Checkbox, Field } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { CheckIcon, SignOutIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { ThemePicker } from '@/components/ThemePicker';
import { Loading } from '@/features/member/MemberPage';
import { ApiError } from '@/lib/api';
import { dayName } from '@/lib/dates';
import { parentToken } from '@/lib/session';
import { memberToken } from '@/lib/storage';
import { accountApi } from '@/features/account/accountApi';
import { applyTheme } from '@/lib/theme';
import { parentApi } from '../kidsApi';
import { GoSignIn } from '@/features/auth/EmailSignIn';
import { ChatBox } from '../shared/ChatBox';
import { AdultsPanel, KidBadges, KidForm } from '../shared/FamilyForms';
import { Qr, passText } from '../shared/qr';
import { roomName, timeOf, type ParentData } from '../types';

type Tab = 'checkin' | 'kids' | 'chat';

/** The parent's own page: check in, the pickup pass, their children, and messages with the teachers. */
export function ParentPage() {
  const toast = useToast();
  const [token, setToken] = useState(parentToken.get());
  const [data, setData] = useState<ParentData | null>(null);
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState<Tab>('checkin');
  const [edit, setEdit] = useState<string | null>(null);
  // Signed in as a member but with no family yet: start one, so the Kids tab always opens check-in.
  const [starting, setStarting] = useState(() => !parentToken.get() && !!memberToken.get());
  useEffect(() => {
    if (!starting) return;
    accountApi.startFamily().then((e) => { if (e.parentToken) { parentToken.set(e.parentToken); setToken(e.parentToken); } }).catch(() => {}).finally(() => setStarting(false));
  }, [starting]);

  const receive = (d: ParentData) => { if (d.family.theme) applyTheme(d.family.theme); setData(d); };
  // A family that was joined to another has a new pass: fetch it once before giving up and signing out.
  const renewed = useRef(false);
  const signOut = useCallback((msg = '') => {
    if (memberToken.get() && !renewed.current) { renewed.current = true; parentToken.clear(); setToken(null); setData(null); setStarting(true); return; }
    signOutEverywhere(); setToken(null); setData(null); setMessage(msg);
  }, []);
  const act = useCallback(async (body: { action: string } & Record<string, unknown>, done?: string) => {
    try {
      receive(await parentApi.act(body));
      if (done) toast(done);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) signOut(e.message);
      else toast((e as Error).message);
      return false;
    }
  }, [toast, signOut]);

  // Load once on sign-in; actions and the 12-second refresh keep it current.
  useEffect(() => { if (token && !data) act({ action: 'pload' }); }, [token]);
  // Keeps the page fresh during service: check-ins, pickup reminders and messages.
  useEffect(() => {
    if (!data) return;
    const t = setInterval(() => {
      const a = document.activeElement as HTMLInputElement | null;
      if (document.hidden || edit || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox')) return;
      act({ action: 'pload' });
    }, 12_000);
    return () => clearInterval(t);
  }, [data, edit, act]);

  if (!token && starting) return <Loading />;
  if (!token) return <GoSignIn message={message} />;
  if (!data) return <Loading />;

  const { family, entries, rooms, reminder, unread } = data;
  const here = entries.filter((e) => !e.outAt);

  return (
    <div className="mx-auto grid max-w-2xl gap-5 px-4 pt-4 pb-16">
      {here.filter((e) => e.care?.notified).map((e) => (
        <div key={e.kidId} role="alert" className="sticky top-2 z-20 rounded-2xl bg-rose-500 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          Please come to {rooms.find((r) => r.id === e.roomId)?.name || 'the classroom'}: {e.name.split(' ')[0]} {e.care!.kind === 'diaper' ? 'needs a diaper change' : `needs you${e.care!.note ? ` (${e.care!.note})` : ''}`}.
        </div>
      ))}
      {reminder && here.length > 0 && (
        <div role="alert" className="sticky top-2 z-20 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-semibold text-amber-950 shadow-lg">
          Service has ended. Please come pick up {here.map((e) => e.name).join(' and ')}.
        </div>
      )}
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500">Kids Ministry</p>
          <h1 className="truncate text-xl font-semibold tracking-tight">{family.parent}</h1>
        </div>
        <ThemePicker save={(t) => parentApi.act({ action: 'setTheme', theme: t })} />
        <button type="button" aria-label="Sign out" title="Sign out" onClick={() => signOut()} className="grid size-10 place-items-center rounded-full text-gray-600 hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/10"><SignOutIcon /></button>
      </header>
      <Segmented label="View" value={tab} onChange={(t) => {
        setTab(t);
        setEdit(null);
        if (t === 'chat' && unread) { setData({ ...data, unread: false }); parentApi.act({ action: 'pseen' }).catch(() => {}); }
      }} options={[{ value: 'checkin', label: 'Check-in' }, { value: 'kids', label: 'My kids' }, { value: 'chat', label: unread ? 'Messages •' : 'Messages' }]} />

      <div key={tab + (edit || '')} className="stagger grid gap-5">
        {tab === 'checkin' && <CheckInTab data={data} act={act} />}
        {tab === 'kids' && (edit ? (
          <KidForm kid={edit === 'new' ? undefined : family.kids.find((k) => k.id === edit)} act={act} onDone={() => setEdit(null)} />
        ) : (
          <>
            <Card title="My kids" aside={<Button variant="primary" size="sm" onClick={() => setEdit('new')}>Add a child</Button>}>
              <ul className="divide-y divide-gray-100 dark:divide-white/5">
                {family.kids.map((k) => (
                  <li key={k.id} className="grid gap-2 py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="font-semibold">{k.name}</p><p className="text-xs text-gray-500">{roomName(rooms, data.kidRooms[k.id])} · {data.history[k.id] || 0} visit{data.history[k.id] === 1 ? '' : 's'}</p></div>
                      <Button size="sm" onClick={() => setEdit(k.id)}>Edit</Button>
                    </div>
                    <KidBadges kid={k} />
                  </li>
                ))}
              </ul>
              {!family.kids.length && <Empty>Add your children so you can check them in.</Empty>}
            </Card>
            <FamilyName parent={family.parent} act={act} />
            <AdultsPanel adults={family.adults} act={act} />
          </>
        ))}
        {tab === 'chat' && (
          <Card title="Messages with the teachers" description="Ask how your child is doing, or reply to a teacher. Teachers see this during service.">
            <ChatBox messages={data.chat} mine="parent" onSend={(text) => act({ action: 'psend', text })} />
          </Card>
        )}
      </div>
    </div>
  );
}

function CheckInTab({ data, act }: { data: ParentData; act: (b: { action: string } & Record<string, unknown>, d?: string) => Promise<boolean> }) {
  const { family, entries, code, date, rooms, kidRooms } = data;
  const here = entries.filter((e) => !e.outAt);
  const inIds = new Set(here.map((e) => e.kidId));
  const waiting = family.kids.filter((k) => !inIds.has(k.id));
  const [picked, setPicked] = useState<string[]>(() => waiting.map((k) => k.id));
  const toast = useToast();
  return (
    <>
      {here.length > 0 && (
        <Card className="text-center ring-2 ring-emerald-500">
          <h2 className="text-lg font-semibold">Your pickup pass</h2>
          <p className="mt-1 text-sm text-gray-500">Show this at the check-in desk to get your labels, and again at pickup. Each child has their own code, for today only.</p>
          <Qr text={passText(date, code)} className="mx-auto mt-4 block w-44 rounded-2xl bg-white p-3 shadow-md [&_svg]:h-auto [&_svg]:w-full" />
          <p className="mt-3 font-mono text-4xl font-bold tracking-[.12em]">{code}</p>
          <ul className="mt-4 grid gap-2 text-left">
            {here.map((e) => <li key={e.kidId} className="flex items-center justify-between gap-2"><b>{e.name} <span className="font-mono text-gray-500">{e.code}</span></b><Badge tone="g" icon={<CheckIcon className="size-3" />}>{roomName(rooms, e.roomId)} · in at {timeOf(e.inAt)}</Badge></li>)}
          </ul>
        </Card>
      )}
      <Card title="Check in for today" description={dayName(date)}>
        {!family.kids.length ? <Empty>Add your children under My kids first.</Empty> : waiting.length ? (
          <div className="grid gap-2">
            {waiting.map((k) => (
              <Checkbox key={k.id} className="rounded-xl bg-gray-50 px-3 py-2 dark:bg-white/5" checked={picked.includes(k.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, k.id] : picked.filter((x) => x !== k.id))}
                label={<span><b>{k.name}</b><br /><span className="text-xs text-gray-500">{roomName(rooms, kidRooms[k.id])}{k.allergies ? ` · Allergy: ${k.allergies}` : ''}</span></span>} />
            ))}
            <Button variant="primary" className="mt-2" onClick={() => {
              const kidIds = picked.filter((id) => waiting.some((k) => k.id === id));
              if (!kidIds.length) return toast('Pick at least one child.');
              act({ action: 'checkin', kidIds }, 'Checked in. Show your pass at the desk.');
            }}>Check in</Button>
          </div>
        ) : <Empty>Everyone is checked in.</Empty>}
        {entries.filter((e) => e.outAt).map((e) => <p key={e.kidId} className="mt-2 flex justify-between text-sm text-gray-500"><span>{e.name}</span><span>Picked up at {timeOf(e.outAt!)}</span></p>)}
      </Card>
    </>
  );
}

function FamilyName({ parent, act }: { parent: string; act: (b: { action: string } & Record<string, unknown>, d?: string) => Promise<boolean> }) {
  const [name, setName] = useState(parent);
  return (
    <Card title="Family details">
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); act({ action: 'saveFamily', parent: name }, 'Saved.'); }}>
        <Field label="Your name"><NameFields who="Your" idPrefix="fparent" value={name} onChange={(n) => setName(n.name)} /></Field>
        <Button variant="primary" type="submit" className="justify-self-start">Save</Button>
      </form>
    </Card>
  );
}
