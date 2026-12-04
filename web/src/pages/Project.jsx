import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams, Navigate } from 'react-router-dom';
import { ExternalLink, MapPin } from 'lucide-react';
import { api, session } from '@/lib/api';
import { money, date, label } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent, Badge, Button, Tabs, Input, Textarea, Select, Label, Alert, Empty } from '@/components/ui';
import StageTracker from '@/components/StageTracker';
import GateActions from '@/components/GateActions';

const OTP_GATES = ['estimate_accepted', 'site_accepted', 'change_customer'];
const DECLINABLE = ['estimate_accepted', 'change_customer'];

function EstimateView({ est }) {
  if (!est) return <Empty>Your estimate is being prepared.</Empty>;
  return (
    <div className="space-y-4 text-sm">
      <table className="w-full">
        <tbody>
          {est.lines.map((l) => <tr key={l.key} className="border-b border-slate-100"><td className="py-1.5">{l.label} × {l.units}</td><td className="text-right">{money(l.total, est.currency)}</td></tr>)}
          <tr><td className="py-1.5 text-slate-500">Contingency ({Math.round(est.contingency * 100)}%)</td><td className="text-right">{money(est.subtotal * est.contingency, est.currency)}</td></tr>
          {est.discount > 0 && <tr><td className="text-slate-500">Discount</td><td className="text-right">−{money(est.discount, est.currency)}</td></tr>}
          <tr className="font-semibold"><td className="pt-2">Total</td><td className="pt-2 text-right">{money(est.price, est.currency)}</td></tr>
        </tbody>
      </table>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><p className="font-medium">Timeline · {est.timeline.totalDays} working days</p>
          {[...est.timeline.ours.map((s) => [s, 'us']), ...est.timeline.customer.map((s) => [s, 'you'])].map(([s, who]) => (
            <p key={s.step} className="text-slate-600">{s.step}: {s.days}d <Badge variant={who === 'you' ? 'amber' : 'sky'}>{who}</Badge></p>))}
        </div>
        <div><p className="font-medium">Payments</p>{est.milestones.map((m) => <p key={m.key} className="text-slate-600">{label(m.key)} ({m.pct * 100}%): {money(m.amount, est.currency)}</p>)}</div>
      </div>
      <div><p className="font-medium">Assumptions</p><ul className="list-disc pl-5 text-slate-600">{est.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>
      <p className="text-xs text-slate-500">Valid until {date(est.validUntil)}</p>
    </div>
  );
}

function GateCard({ gate, d, reload }) {
  const [direction, setDirection] = useState('A');
  const [brief, setBrief] = useState(gate.payload.brief || {});
  const p = gate.payload;
  const extra = gate.type === 'design_approved' ? () => ({ edits: { direction } }) : gate.type === 'brief_confirmed' ? () => ({ edits: { goals: brief.goals, pages: Number(brief.pages) || brief.pages, deadline: brief.deadline, budget: brief.budget } }) : undefined;
  return (
    <Card className="border-amber-200 bg-amber-50/30">
      <CardHeader><div className="flex items-center justify-between"><CardTitle>{gate.title}</CardTitle><Badge variant="amber">Waiting for you</Badge></div></CardHeader>
      <CardContent>
        <GateActions gate={gate} endpoint="/portal/gates" needsOtp={OTP_GATES.includes(gate.type)} canDecline={DECLINABLE.includes(gate.type)} extra={extra} onDone={reload}>
          {gate.type === 'brief_confirmed' && (
            <div className="space-y-2 text-sm">
              <p className="text-slate-600">{p.summary}</p>
              {['goals', 'pages', 'deadline', 'budget'].map((k) => (
                <div key={k} className="grid grid-cols-4 items-center gap-2"><Label className="capitalize">{k}</Label>
                  <Input className="col-span-3" value={brief[k] ?? ''} onChange={(e) => setBrief({ ...brief, [k]: e.target.value })} /></div>))}
              <p className="text-xs text-slate-500">Type: {brief.type} · Features: {(brief.features || []).join(', ') || 'none'} · Content ready: {brief.contentReady ? 'yes' : 'no'} · Brand: {brief.brand}</p>
            </div>
          )}
          {gate.type === 'estimate_accepted' && <><p className="text-sm text-slate-600">{p.proposal}</p><EstimateView est={p.estimate} /></>}
          {gate.type === 'design_approved' && (
            <div className="space-y-2 text-sm">
              <p>Version {p.version} · revision rounds used: {p.roundsUsed}/2 included. Preview and pin comments in the <b>Design & staging</b> tab.</p>
              <div className="flex items-center gap-2"><Label>Direction</Label>
                <Select className="w-48" value={direction} onChange={(e) => setDirection(e.target.value)}>{p.directions?.map((x) => <option key={x.key} value={x.key}>{x.key}: {x.name}</option>)}</Select></div>
            </div>
          )}
          {gate.type === 'site_accepted' && <p className="text-sm">Review your staging site: <a className="text-brand-600 underline" href={p.stagingUrl} target="_blank" rel="noreferrer">open staging</a>. One feedback round is included.</p>}
          {gate.type === 'change_customer' && <p className="text-sm">{p.reason}: <b>{money(p.quote.price, p.quote.currency)}</b>. {p.description}</p>}
        </GateActions>
      </CardContent>
    </Card>
  );
}

function Preview({ d, reload }) {
  const [target, setTarget] = useState(d.project.staging_url ? 'staging' : 'design');
  const [direction, setDirection] = useState('A');
  const [pinMode, setPinMode] = useState(false);
  const url = target === 'staging' ? d.project.staging_url : d.project.artifacts.previewUrl && `${d.project.artifacts.previewUrl}&direction=${direction}`;
  if (!url) return <Empty>Design previews appear here once our UX/UI agent publishes them.</Empty>;
  async function pin(e) {
    if (!pinMode) return;
    const r = e.currentTarget.getBoundingClientRect();
    const body = window.prompt('Your comment for this spot');
    if (!body) return;
    await api(`/portal/projects/${d.project.id}/comments`, { method: 'POST', body: { target, x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, body } });
    setPinMode(false); reload();
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs tabs={[['design', 'Design'], ...(d.project.staging_url ? [['staging', 'Staging site']] : [])]} value={target} onChange={setTarget} />
        {target === 'design' && <Select className="w-40" value={direction} onChange={(e) => setDirection(e.target.value)}><option value="A">A: Calm Sky</option><option value="B">B: Warm Sand</option></Select>}
        <Button size="sm" variant={pinMode ? 'default' : 'outline'} onClick={() => setPinMode(!pinMode)}><MapPin size={14} /> {pinMode ? 'Click the screen…' : 'Pin a comment'}</Button>
        <a href={url} target="_blank" rel="noreferrer"><Button size="sm" variant="ghost"><ExternalLink size={14} /> Open</Button></a>
      </div>
      <div className="relative overflow-hidden rounded-2xl border">
        <iframe title="preview" src={url} className="h-[28rem] w-full" />
        <div className={`absolute inset-0 ${pinMode ? 'cursor-crosshair bg-brand-500/5' : 'pointer-events-none'}`} onClick={pin}>
          {d.comments.filter((c) => c.target === target).map((c) => (
            <span key={c.id} title={`${c.author}: ${c.body}`} className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white shadow" style={{ left: `${c.x}%`, top: `${c.y}%` }}>●</span>
          ))}
        </div>
      </div>
      {d.comments.filter((c) => c.target === target).map((c) => <p key={c.id} className="text-sm text-slate-600"><b>{c.author}:</b> {c.body}</p>)}
    </div>
  );
}

export default function Project() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('overview');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [book, setBook] = useState([]);
  const [change, setChange] = useState({ description: '', key: 'page', units: 1 });
  const [otp, setOtp] = useState('');
  const load = useCallback(() => api(`/portal/projects/${id}`).then(setD).catch((e) => setErr(e.message)), [id]);

  useEffect(() => {
    const paid = params.get('paid');
    (paid ? api(`/portal/invoices/${paid}/confirm`, { method: 'POST' }).finally(() => setParams({})) : Promise.resolve()).then(load);
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab === 'support') api('/portal/pricebook').then(setBook); }, [tab]);

  if (session.get()?.user?.role !== 'customer') return <Navigate to="/login" />;
  if (!d) return <div className="container-x py-10"><Alert>{err}</Alert><p className="text-slate-400">Loading…</p></div>;
  const { project: p } = d;
  const pending = d.gates.filter((g) => g.status === 'pending');
  const act = (fn) => async (...a) => { setErr(''); try { await fn(...a); await load(); } catch (e) { setErr(e.message); } };

  const pay = act(async (inv) => {
    const r = await api(`/portal/invoices/${inv.id}/checkout`, { method: 'POST', body: { otp } });
    window.location.href = r.url;
  });

  return (
    <div className="container-x space-y-6 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-2xl font-bold">{p.title}</h1><p className="text-sm text-slate-500">Your contact: Leo, Lead Manager (AI agent) · replies within 1 working hour</p></div>
        <Badge variant={p.status === 'active' ? 'green' : 'gray'}>{p.status}</Badge>
      </div>
      <Card className="p-5"><StageTracker stages={d.stages} current={p.stage} status={p.status} /></Card>
      <Alert>{err}</Alert>
      <Tabs value={tab} onChange={setTab} tabs={[['overview', `Overview${pending.length ? ` (${pending.length})` : ''}`], ['estimate', 'Estimate'], ['invoices', 'Invoices'], ['preview', 'Design & staging'], ['messages', 'Messages'], ['files', 'Files'], ['support', 'Changes & support']]} />

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {pending.length === 0 && <Card className="p-5 text-sm text-slate-500">Nothing needs your review right now. Our agents are working on <b>{d.stages[p.stage - 1]}</b>.</Card>}
            {pending.map((g) => <GateCard key={g.id} gate={g} d={d} reload={load} />)}
            {p.live_url && !p.csat && (
              <Card className="p-5"><p className="mb-2 font-medium">How did we do?</p>
                <div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <Button key={n} variant="outline" onClick={act(() => api(`/portal/projects/${id}/csat`, { method: 'POST', body: { score: n } }))}>{n}★</Button>)}</div></Card>
            )}
          </div>
          <div className="space-y-4">
            <Card><CardHeader><CardTitle>Dates</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
              {d.schedule.length ? d.schedule.map((s) => <div key={s.step} className="flex justify-between"><span>{s.step} <Badge variant={s.who === 'you' ? 'amber' : 'sky'}>{s.who}</Badge></span><span className="text-slate-500">{s.due}</span></div>) : <Empty>After your estimate.</Empty>}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Decisions</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
              {d.gates.filter((g) => g.status !== 'pending').map((g) => <p key={g.id}><Badge variant={g.status === 'approved' ? 'green' : 'amber'}>{label(g.status)}</Badge> {g.title} <span className="text-xs text-slate-400">· {g.decided_by_name}, {date(g.decided_at)}</span></p>)}
            </CardContent></Card>
            {!['cancelled', 'closed', 'declined'].includes(p.status) && (
              <Button variant="ghost" className="text-rose-600" onClick={act(async () => { const reason = window.prompt('Why do you want to cancel? Our owner reviews every request within 24 hours.'); if (reason) await api(`/portal/projects/${id}/cancel`, { method: 'POST', body: { reason } }); })}>Cancel project</Button>
            )}
          </div>
        </div>
      )}

      {tab === 'estimate' && <Card className="p-5"><EstimateView est={p.estimate} /></Card>}

      {tab === 'invoices' && (
        <Card className="p-5 space-y-3">
          {d.invoices.length === 0 && <Empty>No invoices yet.</Empty>}
          {d.invoices.some((i) => i.status === 'open') && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Payments need a one-time code.
              <Button size="sm" variant="outline" onClick={act(() => api('/auth/action-code', { method: 'POST' }))}>Send code</Button>
              <Input className="w-32" placeholder="6-digit code" value={otp} onChange={(e) => setOtp(e.target.value)} /></div>
          )}
          {d.invoices.map((i) => (
            <div key={i.id} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm">
              <span>{label(i.milestone)} payment · {money(i.amount, i.currency)} {i.refunded > 0 && <Badge variant="gray">refunded {money(i.refunded, i.currency)}</Badge>}</span>
              {i.status === 'open' ? <Button size="sm" onClick={() => pay(i)}>Pay securely</Button> : <Badge variant="green">{i.status} {i.paid_at && date(i.paid_at)}</Badge>}
            </div>
          ))}
        </Card>
      )}

      {tab === 'preview' && <Card className="p-5"><Preview d={d} reload={load} /></Card>}

      {tab === 'messages' && (
        <Card className="p-5 space-y-3">
          <div className="max-h-[28rem] space-y-2 overflow-y-auto">
            {d.messages.map((m, i) => (
              <div key={i} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.author_type === 'customer' ? 'ml-auto bg-brand-600 text-white' : 'bg-slate-100'}`}>
                <p className="text-xs opacity-70">{m.author_type === 'agent' ? `${label(m.author)} (AI agent)` : m.author} · {date(m.created_at)}</p>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </div>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(async () => { await api(`/portal/projects/${id}/messages`, { method: 'POST', body: { body: msg } }); setMsg(''); })(); }}>
            <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message your Lead Manager…" /><Button type="submit">Send</Button>
          </form>
        </Card>
      )}

      {tab === 'files' && (
        <Card className="p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="up">Upload brand assets / content (max 5 MB):</Label>
            <input id="up" type="file" className="text-sm" onChange={(e) => {
              const file = e.target.files[0]; if (!file) return;
              const r = new FileReader();
              r.onload = act(() => api(`/portal/projects/${id}/files`, { method: 'POST', body: { name: file.name, contentBase64: String(r.result).split(',')[1] } }));
              r.readAsDataURL(file);
            }} />
          </div>
          {p.artifacts.checklist && <p className="text-sm text-slate-500">Checklist: {p.artifacts.checklist.join(' · ')}</p>}
          {d.files.map((f) => (
            <div key={f.id} className="flex justify-between border-b border-slate-100 py-2 text-sm">
              <span>{f.name} <Badge variant="gray">{f.kind}</Badge> <span className="text-xs text-slate-400">{f.licence}</span></span>
              {f.kind !== 'handover' && <button className="text-brand-600 underline" onClick={async () => {
                const res = await fetch(`/api/portal/files/${f.id}`, { headers: { Authorization: `Bearer ${session.get().token}` } });
                const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = f.name; a.click();
              }}>Download</button>}
            </div>
          ))}
        </Card>
      )}

      {tab === 'support' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card><CardHeader><CardTitle>Request a change</CardTitle></CardHeader><CardContent className="space-y-2">
            <Textarea placeholder="Describe the change" value={change.description} onChange={(e) => setChange({ ...change, description: e.target.value })} />
            <div className="flex gap-2">
              <Select value={change.key} onChange={(e) => setChange({ ...change, key: e.target.value })}>{book.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}</Select>
              <Input type="number" min="1" className="w-24" value={change.units} onChange={(e) => setChange({ ...change, units: Number(e.target.value) })} />
            </div>
            <Button onClick={act(async () => { await api(`/portal/projects/${id}/changes`, { method: 'POST', body: { description: change.description, components: [{ key: change.key, units: change.units }] } }); setChange({ ...change, description: '' }); })}>Get a quote</Button>
            <p className="text-xs text-slate-500">You'll get a small quote. Work starts only after you approve it.</p>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Support tickets</CardTitle></CardHeader><CardContent className="space-y-2">
            {p.stage < 9 ? <Empty>Support opens after launch; use Messages until then.</Empty> : (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const body = e.target.t.value; act(async () => { await api(`/portal/projects/${id}/tickets`, { method: 'POST', body: { body } }); e.target.reset(); })(); }}>
                <Input name="t" placeholder="What do you need help with?" /><Button type="submit">Send</Button>
              </form>)}
            {d.tickets.map((t) => <p key={t.id} className="text-sm"><Badge variant={t.status === 'resolved' ? 'green' : 'amber'}>{label(t.status)}</Badge> {t.body} <span className="text-slate-500">{t.reply}</span></p>)}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
