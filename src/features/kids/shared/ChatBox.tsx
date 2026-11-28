import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { shortDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { timeOf, type Message } from '../types';

/** A conversation between a family and the Kids Team. mine is which side the viewer is on. */
export function ChatBox({ messages, mine, onSend, quick }: { messages: Message[]; mine: Message['from']; onSend: (text: string) => Promise<unknown>; quick?: string[] }) {
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [messages.length]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await onSend(text);
    setText('');
  };
  return (
    <div className="grid gap-3">
      {quick && (
        <div className="flex flex-wrap gap-1.5">
          {quick.map((q) => <button key={q} type="button" onClick={() => setText(q)} className="rounded-full bg-accent-50 px-3 py-1 text-xs font-medium text-accent-700 hover:bg-accent-100 dark:bg-accent-400/10 dark:text-accent-300">{q}</button>)}
        </div>
      )}
      <div ref={log} className="grid max-h-[50vh] gap-2 overflow-y-auto rounded-2xl bg-gray-50 p-3 dark:bg-white/5">
        {messages.map((m, i) => (
          <div key={i} className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-sm', m.from === mine ? 'justify-self-end bg-accent-600 text-white' : 'justify-self-start bg-white shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-800 dark:ring-white/10')}>
            <div className={cn('text-[11px]', m.from === mine ? 'text-white/75' : 'text-gray-500')}>{m.name} · {shortDate(m.at.slice(0, 10))}, {timeOf(m.at)}</div>
            <div className="break-words">{m.text}</div>
          </div>
        ))}
        {!messages.length && <p className="py-4 text-center text-sm text-gray-500">No messages yet.</p>}
      </div>
      <form className="flex gap-2" onSubmit={send}>
        <Input aria-label="Message" placeholder="Write a message" maxLength={500} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        <Button variant="primary" type="submit">Send</Button>
      </form>
    </div>
  );
}
