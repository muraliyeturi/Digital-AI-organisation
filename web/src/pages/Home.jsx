import { useEffect, useState } from 'react';
import { ShieldCheck, Clock, Wallet, UserCheck, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import { money } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle, CardDescription, Badge, Select } from '@/components/ui';
import ChatWidget from '@/components/ChatWidget';
import AgentAvatar from '@/components/AgentAvatar';

const WORK = [
  { name: 'Bloom Dental', type: 'Business website', tint: 'from-sky-100 to-cyan-50' },
  { name: 'Atlas Coffee Co.', type: 'Shopify store', tint: 'from-amber-100 to-orange-50' },
  { name: 'Launchpad Summit', type: 'Landing page', tint: 'from-violet-100 to-fuchsia-50' },
];
const PROMISES = [
  [Clock, 'Estimate in 24 hours', 'A written quote with scope, price, timeline and assumptions.'],
  [UserCheck, 'Humans approve every gate', 'You approve brief, estimate, design and final site. Our owner approves everything internal.'],
  [Wallet, 'Pay as you approve', '40% deposit · 30% at design approval · 30% before launch.'],
  [ShieldCheck, 'Secure by default', 'HTTPS, security headers, spam protection, daily backups.'],
];

export default function Home() {
  const [currency, setCurrency] = useState('USD');
  const [cat, setCat] = useState(null);
  const [chat, setChat] = useState(false);
  useEffect(() => { api(`/public/catalog?currency=${currency}`).then(setCat); }, [currency]);

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-brand-50 via-white to-sky-50" />
        <div className="container-x grid gap-10 py-20 md:grid-cols-2 md:py-28">
          <div className="space-y-6">
            <Badge variant="sky">AI agents · human owner in control</Badge>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 md:text-5xl">Your website, designed, built and launched by AI agents.</h1>
            <p className="text-lg text-slate-600">Describe the site you need. Get a written estimate within 24 hours. Approve each step: nothing moves forward without a human saying yes.</p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={() => setChat(true)}>Describe your site <ArrowRight size={18} /></Button>
              <a href="#packages"><Button size="lg" variant="outline">See pricing</Button></a>
            </div>
          </div>
          <Card className="self-center p-6">
            <p className="mb-4 text-sm font-medium text-slate-500">Meet the team</p>
            <div className="grid grid-cols-5 gap-3">
              {cat?.agents.map((a) => (
                <div key={a.key} className="flex flex-col items-center gap-1 text-center" title={a.title}>
                  <AgentAvatar agent={a.key} size={48} />
                  <span className="text-xs font-medium text-slate-700">{a.name}</span><span className="text-[11px] leading-tight text-slate-500">{a.title}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Every team member is an AI agent. A human owner oversees the business and can be reached at any time.</p>
          </Card>
        </div>
      </section>

      <section className="container-x grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        {PROMISES.map(([Icon, t, d]) => (
          <Card key={t} className="p-5"><Icon className="mb-3 text-brand-600" size={22} /><p className="font-semibold">{t}</p><p className="mt-1 text-sm text-slate-500">{d}</p></Card>
        ))}
      </section>

      <section id="packages" className="container-x py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-2xl font-bold text-slate-900">Packages</h2><p className="text-slate-500">Sample prices; your estimate is built from your brief.</p></div>
          <Select className="w-28" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency">
            {(cat?.currencies || ['USD']).map((c) => <option key={c}>{c}</option>)}
          </Select>
        </div>
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {cat?.packages.map((p) => (
            <Card key={p.key} className="flex flex-col">
              <CardHeader><CardTitle>{p.name}</CardTitle><CardDescription>{p.scope}</CardDescription></CardHeader>
              <CardContent className="mt-auto">
                <p className="text-lg font-semibold text-slate-900">{money(p.range[0], currency)}–{money(p.range[1], currency)}{p.key === 'care' && <span className="text-sm font-normal">/mo</span>}</p>
                <p className="text-xs text-slate-500">{p.duration}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-4 text-sm text-slate-500">Add-ons: copywriting, SEO setup, hosting & care plans, extra languages (incl. Arabic right-to-left).</p>
      </section>

      <section id="how" className="container-x py-12">
        <h2 className="mb-6 text-2xl font-bold text-slate-900">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {cat?.stages.map((s, i) => (
            <li key={s} className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">{i + 1}</span>
              <span className="text-sm">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-slate-500">You approve at: {cat?.customerGates.map((g) => g.title).join(' · ')}.</p>
      </section>

      <section className="container-x py-12">
        <h2 className="mb-6 text-2xl font-bold text-slate-900">Recent work</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {WORK.map((w) => (
            <Card key={w.name} className="overflow-hidden">
              <div className={`h-40 bg-gradient-to-br ${w.tint}`} />
              <CardContent className="pt-4"><p className="font-semibold">{w.name}</p><p className="text-sm text-slate-500">{w.type}</p></CardContent>
            </Card>
          ))}
        </div>
      </section>

      <ChatWidget open={chat} setOpen={setChat} currency={currency} />
    </>
  );
}
