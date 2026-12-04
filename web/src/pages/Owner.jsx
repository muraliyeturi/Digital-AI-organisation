import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Pause, Play, Power } from 'lucide-react';
import { api, session } from '@/lib/api';
import { money, date, label } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent, Badge, Button, Tabs, Input, Label, Alert, Empty } from '@/components/ui';
import GateActions from '@/components/GateActions';
import AgentAvatar from '@/components/AgentAvatar';

const Json = ({ v }) => <pre className="max-h-64 overflow-auto rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify(v, null, 2)}</pre>;
const Stat = ({ k, v }) => <Card className="p-4"><p className="text-xs text-slate-500">{k}</p><p className="text-2xl font-semibold">{v}</p></Card>;

function GatePayload({ g }) {
  const p = g.payload;
  if (g.type === 'estimate_released') return (
    <div className="space-y-1 text-sm">
      <p><b>{money(p.estimate.price, p.estimate.currency)}</b> · {p.estimate.timeline.totalDays} working days · margin <b>{Math.round(p.margin.margin * 100)}%</b> {!p.margin.ok && <Badge variant="red">below target</Badge>}</p>
      <p className="text-slate-500">{p.estimate.lines.map((l) => `${l.label}×${l.units}`).join(', ')}</p>
      {p.risks?.length > 0 && <p className="text-amber-700">Risks: {p.risks.join('; ')}</p>}
    </div>);
  if (g.type === 'design_ready' || g.type === 'code_ready') return (
    <p className="text-sm">{g.type === 'code_ready' && <>{p.pr} · {p.summary} · </>}<a className="text-brand-600 underline" href={p.previewUrl} target="_blank" rel="noreferrer">Open preview</a>
      {p.brief && <span className="text-slate-500"> · Brief: {p.brief.goals}</span>}</p>);
  if (g.type === 'release_ready') return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <div><p className="font-medium">QA</p><p>Bugs critical/high/low: {p.qa.bugs.critical}/{p.qa.bugs.high}/{p.qa.bugs.low}</p><p>Lighthouse: {Object.entries(p.qa.lighthouse).map(([k, v]) => `${k} ${v}`).join(', ')}</p><p>{p.qa.browsers.join(', ')}</p></div>
      <div><p className="font-medium">Security</p><p>Findings critical/high: {p.security.findings.critical}/{p.security.findings.high}</p><p>HTTPS ✓ Headers ✓ Backups {p.security.backups}</p></div>
    </div>);
  if (g.type === 'go_live') return <p className="text-sm">Checklist: {p.checklist.join(' · ')}</p>;
  if (g.type === 'change_owner') return <p className="text-sm">{p.reason}: {p.description} → <b>{money(p.quote.price, p.quote.currency)}</b> (original scope {money(p.scopeBefore, p.quote.currency)})</p>;
  return <Json v={p} />;
}

function OwnerGate({ g, reload }) {
  const [adj, setAdj] = useState({ discount: '', contingency: '' });
  const extra = () => {
    const a = {};
    if (adj.discount) a.discount = Number(adj.discount);
    if (adj.contingency) a.contingency = Number(adj.contingency) / 100;
    return Object.keys(a).length ? { adjustments: a } : {};
  };
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Gate {g.no}: {g.title}</CardTitle>
          <span className="text-xs text-slate-500">Project #{g.project_id} · {g.ageHours}h old {g.ageHours > g.targetHours && <Badge variant="red">over 1 day</Badge>}</span>
        </div>
        <p className="text-sm text-slate-500">Prepared by {label(g.prepared_by)} · Recommendation: {g.recommendation}</p>
      </CardHeader>
      <CardContent>
        <GateActions gate={g} endpoint="/owner/gates" canDecline={['change_owner', 'owner_case'].includes(g.type)} extra={g.type.match(/estimate_released|change_owner/) ? extra : undefined} onDone={reload}>
          <GatePayload g={g} />
          {g.type.match(/estimate_released|change_owner/) && (
            <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-slate-500">With "Request changes":</span>
              <Input className="w-32" placeholder="Discount" value={adj.discount} onChange={(e) => setAdj({ ...adj, discount: e.target.value })} />
              {g.type === 'estimate_released' && <Input className="w-36" placeholder="Contingency %" value={adj.contingency} onChange={(e) => setAdj({ ...adj, contingency: e.target.value })} />}
            </div>
          )}
        </GateActions>
      </CardContent>
    </Card>
  );
}

function ProjectDetail({ id }) {
  const [d, setD] = useState(null);
  useEffect(() => { api(`/owner/projects/${id}`).then(setD); }, [id]);
  if (!d) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Discussion & customer thread</CardTitle></CardHeader><CardContent className="max-h-96 space-y-1 overflow-y-auto text-sm">
        {d.messages.map((m) => <div key={m.id} className="flex gap-2"><AgentAvatar agent={m.author} size={26} /><p><Badge variant={m.channel === 'internal' ? 'gray' : 'sky'}>{m.channel}</Badge> <b>{label(m.author)}</b>: {m.body}</p></div>)}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Gates & hand-offs</CardTitle></CardHeader><CardContent className="max-h-96 space-y-1 overflow-y-auto text-sm">
        {d.gates.map((g) => <p key={g.id}><Badge variant={g.status === 'approved' ? 'green' : g.status === 'pending' ? 'amber' : 'gray'}>{g.status}</Badge> {g.title} {g.decided_by_name && `· ${g.decided_by_name} ${date(g.decided_at)}`} {g.comment && `— “${g.comment}”`}</p>)}
        <hr className="my-2" />
        {d.handoffs.map((h) => <p key={h.id} className="text-slate-600">Stage {h.stage}: {label(h.from_agent)} → {label(h.to_agent)}: {h.note.done} {h.acknowledged_at ? '✓' : '(not acknowledged)'}</p>)}
      </CardContent></Card>
      <Card className="lg:col-span-2"><CardHeader><CardTitle>Audit log</CardTitle></CardHeader><CardContent className="max-h-72 overflow-y-auto text-xs">
        {d.audit.map((a) => <p key={a.id} className={a.ok ? '' : 'text-rose-600'}>{date(a.created_at)} · {a.actor} · {a.action}</p>)}
      </CardContent></Card>
    </div>
  );
}

export default function Owner() {
  const user = session.get()?.user;
  const isOwner = user?.role === 'owner';
  const [tab, setTab] = useState('queue');
  const [queue, setQueue] = useState([]);
  const [floor, setFloor] = useState(null);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(null);
  const [book, setBook] = useState(null);
  const [ask, setAsk] = useState({ agent: 'ceo', q: '', a: '' });
  const [rev, setRev] = useState({ email: '', name: '', password: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      setQueue(await api('/owner/queue'));
      if (isOwner) { setFloor(await api('/owner/floor')); setProjects(await api('/owner/projects')); }
    } catch (e) { setErr(e.message); }
  }, [isOwner]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (tab === 'pricebook' && isOwner) api('/owner/pricebook').then(setBook); }, [tab, isOwner]);

  if (!['owner', 'reviewer'].includes(user?.role)) return <Navigate to="/staff" />;
  const act = (fn) => async () => { setErr(''); setOk(''); try { await fn(); await load(); } catch (e) { setErr(e.message); } };
  const control = (scope, id, paused) => act(() => api('/owner/controls', { method: 'POST', body: { scope, id, paused } }));

  const tabs = [['queue', `Approvals (${queue.length})`], ...(isOwner ? [['floor', 'Agent Floor'], ['projects', 'Projects'], ['money', 'Money'], ['pricebook', 'Price book'], ['team', 'Reviewers']] : [])];

  return (
    <div className="container-x space-y-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold">{isOwner ? 'Owner dashboard' : 'Reviewer queue'}</h1><p className="text-sm text-slate-500">Signed in as {user.name} ({user.role})</p></div>
        {isOwner && floor && (floor.companyPaused
          ? <Button variant="success" onClick={control('company', undefined, false)}><Play size={16} /> Resume company</Button>
          : <Button variant="destructive" onClick={control('company', undefined, true)}><Power size={16} /> Stop all agents</Button>)}
      </div>
      {floor?.companyPaused && <Alert>All agents are paused company-wide.</Alert>}
      <Alert>{err}</Alert><Alert variant="ok">{ok}</Alert>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'queue' && <div className="space-y-4">{queue.length === 0 ? <Card><Empty>No gates waiting on you. 🎉</Empty></Card> : queue.map((g) => <OwnerGate key={g.id} g={g} reload={load} />)}</div>}

      {tab === 'floor' && floor && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-5">
            <Stat k="Leads" v={floor.pipeline.leads} /><Stat k="Estimates sent" v={floor.pipeline.estimatesSent} /><Stat k="Accepted" v={floor.pipeline.accepted} />
            <Stat k="In delivery" v={floor.pipeline.inDelivery} /><Stat k="Launched" v={floor.pipeline.launched} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {floor.agents.map((a) => (
              <Card key={a.key} className="p-4">
                <div className="flex items-center gap-3">
                  <AgentAvatar agent={a.key} size={44} status={a.paused ? 'paused' : a.task ? 'busy' : 'idle'} />
                  <div><p className="text-sm font-semibold">{a.name}</p><p className="text-xs text-slate-500">{a.title}</p></div>
                </div>
                <p className="mt-2 truncate text-xs text-slate-500">{a.paused ? 'Paused' : a.task ? `${a.task} · #${a.project_id}` : 'Idle'}</p>
                <Button size="sm" variant="ghost" className="mt-1" onClick={control('agent', a.key, !a.paused)}>{a.paused ? <><Play size={12} /> Resume</> : <><Pause size={12} /> Pause</>}</Button>
              </Card>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Ask an agent</CardTitle></CardHeader><CardContent className="space-y-2">
              <div className="flex gap-2">
                <select className="rounded-xl border border-slate-200 px-2 text-sm" value={ask.agent} onChange={(e) => setAsk({ ...ask, agent: e.target.value })}>{floor.agents.map((a) => <option key={a.key} value={a.key}>{a.title}</option>)}</select>
                <Input value={ask.q} placeholder="What are you working on?" onChange={(e) => setAsk({ ...ask, q: e.target.value })} />
                <Button onClick={act(async () => { const r = await api(`/owner/agents/${ask.agent}/ask`, { method: 'POST', body: { question: ask.q || 'Status?' } }); setAsk((s) => ({ ...s, a: r.answer })); })}>Ask</Button>
              </div>
              {ask.a && <div className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm"><AgentAvatar agent={ask.agent} size={32} /><p>{ask.a}</p></div>}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Daily reports & brief</CardTitle></CardHeader><CardContent className="max-h-56 space-y-1 overflow-y-auto text-sm">
              {floor.reports.length ? floor.reports.map((r) => <p key={r.id}><b>{label(r.agent)}</b>: {r.body}</p>) : <Empty>Reports are posted daily.</Empty>}
              <Button size="sm" variant="outline" onClick={act(() => api('/owner/scheduler/tick', { method: 'POST' }))}>Run scheduler now</Button>
            </CardContent></Card>
          </div>
          <Card><CardHeader><CardTitle>Inter-agent discussion</CardTitle></CardHeader><CardContent className="max-h-96 space-y-1 overflow-y-auto text-sm">
            {floor.discussion.map((m) => {
              const a = floor.agents.find((x) => x.key === m.author);
              return (
                <div key={m.id} className="flex gap-3 py-1">
                  <AgentAvatar agent={m.author} size={32} />
                  <div><p className="text-xs text-slate-400"><b className="text-slate-700">{a ? `${a.name} · ${a.title}` : label(m.author)}</b> · {date(m.created_at)} · #{m.project_id}</p><p>{m.body}</p></div>
                </div>
              );
            })}
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Task queue</CardTitle></CardHeader><CardContent className="max-h-64 space-y-1 overflow-y-auto text-xs">
            {floor.tasks.map((t) => <p key={t.id}><Badge variant={t.status === 'done' ? 'green' : t.status === 'queued' ? 'sky' : 'red'}>{t.status}</Badge> {t.agent} · {t.action} · #{t.project_id} {t.error}</p>)}
          </CardContent></Card>
        </div>
      )}

      {tab === 'projects' && (
        <div className="space-y-3">
          {projects.length === 0 && <Card><Empty>No projects yet.</Empty></Card>}
          {projects.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="text-left" onClick={() => setOpen(open === p.id ? null : p.id)}>
                  <p className="font-semibold">#{p.id} {p.title}</p><p className="text-sm text-slate-500">{p.customer} · Stage {p.stage}: {p.stageName} · {p.estimate ? money(p.estimate.price, p.currency) : 'no estimate'}</p>
                </button>
                <div className="flex items-center gap-2"><Badge variant={p.status === 'active' ? 'green' : 'gray'}>{p.status}{p.pause_reason ? ` (${p.pause_reason})` : ''}</Badge>
                  <Button size="sm" variant="outline" onClick={control('project', p.id, p.status !== 'paused')}>{p.status === 'paused' ? 'Resume' : 'Pause'}</Button></div>
              </div>
              {open === p.id && <div className="mt-4"><ProjectDetail id={p.id} /></div>}
            </Card>
          ))}
        </div>
      )}

      {tab === 'money' && floor && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat k="Deposits received (USD)" v={money(floor.money.depositsReceived)} /><Stat k="Collected (USD)" v={money(floor.money.collected)} /><Stat k="Outstanding (USD)" v={money(floor.money.outstanding)} />
          </div>
          <Card><CardHeader><CardTitle>Margin per project</CardTitle></CardHeader><CardContent className="space-y-1 text-sm">
            {floor.money.margins.map((m) => <p key={m.id}>#{m.id} {m.title}: <b>{Math.round(m.margin * 100)}%</b> {!m.ok && <Badge variant="red">below 60%</Badge>}</p>)}
          </CardContent></Card>
        </div>
      )}

      {tab === 'pricebook' && book && (
        <Card className="p-5 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {book.items.map((i, idx) => (
              <div key={i.key} className="flex items-center justify-between gap-2 text-sm"><Label>{i.label} <span className="text-slate-400">/{i.unit}</span></Label>
                <Input type="number" className="w-28" value={i.unit_price} onChange={(e) => { const items = [...book.items]; items[idx] = { ...i, unit_price: Number(e.target.value) }; setBook({ ...book, items }); }} /></div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">FX per USD:
            {['AED', 'INR'].map((c) => <span key={c} className="flex items-center gap-1">{c}<Input type="number" className="w-24" value={book.fx[c]} onChange={(e) => setBook({ ...book, fx: { ...book.fx, [c]: Number(e.target.value) } })} /></span>)}
          </div>
          <Button onClick={act(async () => { setBook(await api('/owner/pricebook', { method: 'PUT', body: { items: book.items.map(({ key, unit_price }) => ({ key, unit_price })), fx: { ...book.fx, USD: 1 } } })); setOk('Price book saved.'); })}>Save price book</Button>
        </Card>
      )}

      {tab === 'team' && (
        <Card className="max-w-md p-5 space-y-2">
          <p className="text-sm text-slate-500">Named human reviewers can approve design and code gates.</p>
          {['name', 'email', 'password'].map((k) => <Input key={k} type={k === 'password' ? 'password' : 'text'} placeholder={k} value={rev[k]} onChange={(e) => setRev({ ...rev, [k]: e.target.value })} />)}
          <Button onClick={act(async () => { await api('/owner/reviewers', { method: 'POST', body: rev }); setRev({ email: '', name: '', password: '' }); setOk('Reviewer added.'); })}>Add reviewer</Button>
        </Card>
      )}
    </div>
  );
}
