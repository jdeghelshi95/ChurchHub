import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { staffApi } from '../../kidsApi';
import { ChatBox } from '../../shared/ChatBox';
import { useKids } from '../KidsContext';

const QUICK = ['Does your child have a food preference today?', 'We need more diapers, can you bring some?', 'What time was the last bottle?'];

/** Conversations with families: everyone checked in today, and anyone who has written. */
export function MessagesPage() {
  const { fid } = useParams();
  const { data, act } = useKids();
  const thread = data.chats.find((c) => c.fid === fid);

  // Opening a conversation marks it as read.
  useEffect(() => { if (thread?.unread) staffApi({ action: 'sseen', fid: thread.fid }).catch(() => {}); }, [thread?.fid, thread?.unread]);

  if (fid) {
    const fam = data.families.find((f) => f.id === fid);
    return (
      <>
        <PageHeader title={thread?.parent || fam?.parent || 'Messages'} description={thread?.kids || fam?.kids.map((k) => k.name).join(', ')} actions={<Link to="/kids/messages" className="rounded-xl px-3 py-2 text-sm font-semibold text-accent-600 hover:bg-accent-50 dark:hover:bg-white/5">All messages</Link>} />
        <Card>
          <ChatBox messages={thread?.messages || []} mine="staff" quick={QUICK} onSend={(text) => act({ action: 'ssend', fid, text })} />
        </Card>
      </>
    );
  }
  const list = [...data.chats].sort((a, b) => Number(b.unread) - Number(a.unread) || b.last.localeCompare(a.last));
  return (
    <>
      <PageHeader title="Messages" description="Families checked in today, and anyone who has written." />
      <Card>
        <div className="grid gap-1.5">
          {list.map((c) => (
            <Link key={c.fid} to={`/kids/messages/${c.fid}`} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3 py-2.5 transition hover:bg-gray-100 dark:bg-white/5 dark:hover:bg-white/10">
              <span><span className="block font-medium">{c.parent}</span><span className="text-xs text-gray-500">{c.kids}</span></span>
              {c.unread ? <Badge tone="r" dot>New</Badge> : <span className="text-xs text-gray-500">{c.messages.length || 'No'} message{c.messages.length === 1 ? '' : 's'}</span>}
            </Link>
          ))}
          {!list.length && <Empty>No conversations yet.</Empty>}
        </div>
      </Card>
    </>
  );
}
