import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, MessageCircle, X } from 'lucide-react';
import AgentAvatar from './AgentAvatar';
import { api } from '@/lib/api';
import { Button, Input, Badge } from '@/components/ui';
import { cn } from '@/lib/utils';

/** Website chat connected to the Lead Manager agent (discovery → brief). */
export default function ChatWidget({ open, setOpen, currency }) {
  const [lead, setLead] = useState(null);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef(null);
  const nav = useNavigate();

  useEffect(() => {
    if (!open || lead) return;
    const id = localStorage.getItem('daw.lead');
    (id ? api(`/public/chat/${id}`).catch(() => null) : Promise.resolve(null))
      .then((l) => l && l.status !== 'converted' ? l : api('/public/chat', { method: 'POST', body: { currency } }))
      .then((l) => { localStorage.setItem('daw.lead', l.id); setLead(l); });
  }, [open, lead, currency]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [lead]);

  async function send(msg) {
    if (!msg.trim()) return;
    setBusy(true);
    setErr('');
    try { setLead(await api(`/public/chat/${lead.id}/messages`, { method: 'POST', body: { text: msg } })); setText(''); setPicked([]); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  if (!open) return (
    <button onClick={() => setOpen(true)} aria-label="Open chat"
      className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand-600 px-5 py-3 text-sm font-medium text-white shadow-lg hover:bg-brand-700">
      <MessageCircle size={18} /> Describe your site
    </button>
  );

  return (
    <div className="fixed bottom-5 right-5 z-40 flex h-[34rem] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b bg-gradient-to-r from-brand-50 to-sky-50 px-4 py-3">
        <div className="flex items-center gap-2"><AgentAvatar agent="lead" size={36} />
          <div><p className="text-sm font-semibold">Leo · Lead Manager</p><p className="text-xs text-slate-500">AI agent · human owner oversees</p></div></div>
        <button onClick={() => setOpen(false)} aria-label="Close chat" className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {lead?.messages.map((m, i) => (
          <div key={i} className={cn('max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm', m.author_type === 'visitor' ? 'ml-auto bg-brand-600 text-white' : 'bg-slate-100')}>{m.body}</div>
        ))}
        {lead?.status === 'complete' && (
          <Button className="w-full" onClick={() => nav(`/login?lead=${lead.id}`)}>Create account & see my brief</Button>
        )}
        {lead?.status === 'declined' && <Badge variant="gray">Referred to our human owner</Badge>}
        {err && <p className="text-xs text-rose-600">{err}</p>}
        <div ref={end} />
      </div>
      {lead?.status === 'open' && (
        <div className="space-y-2 border-t p-3">
          {lead.options.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {lead.options.map((o) => (
                <button key={o} onClick={() => (lead.multi ? setPicked((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o])) : send(o))}
                  className={cn('rounded-full border px-3 py-1 text-xs', picked.includes(o) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 hover:bg-slate-50')}>{o}</button>
              ))}
              {lead.multi && <Button size="sm" onClick={() => send(picked.join(', ') || 'none')}>Continue</Button>}
            </div>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer or a question…" disabled={busy} />
            <Button type="submit" size="sm" className="h-10" disabled={busy} aria-label="Send"><Send size={16} /></Button>
          </form>
        </div>
      )}
    </div>
  );
}
