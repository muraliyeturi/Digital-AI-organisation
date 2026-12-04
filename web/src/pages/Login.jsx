import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, session } from '@/lib/api';
import { Button, Card, Input, Label, Alert } from '@/components/ui';

/** Customer sign-in / account creation: verified email + one-time code. */
export default function Login() {
  const [params] = useSearchParams();
  const leadId = params.get('lead');
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', name: '', code: '' });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    try {
      if (!sent) { await api('/auth/otp', { method: 'POST', body: { email: f.email } }); setSent(true); return; }
      const r = await api('/auth/verify', { method: 'POST', body: { email: f.email, code: f.code, name: f.name || undefined, leadId: leadId || undefined } });
      session.set({ token: r.token, user: r.user });
      if (r.projectId) localStorage.removeItem('daw.lead');
      nav(r.projectId ? `/portal/${r.projectId}` : '/portal');
    } catch (e2) { setErr(e2.message); }
  }

  return (
    <div className="container-x grid min-h-[70vh] place-items-center py-12">
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-xl font-semibold">{leadId ? 'Create your account' : 'Sign in to your portal'}</h1>
        <p className="mb-5 text-sm text-slate-500">We email you a one-time code. No password needed.</p>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={f.email} onChange={set('email')} disabled={sent} /></div>
          {leadId && !sent && <div className="space-y-1"><Label htmlFor="name">Your name</Label><Input id="name" value={f.name} onChange={set('name')} /></div>}
          {sent && <div className="space-y-1"><Label htmlFor="code">6-digit code</Label><Input id="code" inputMode="numeric" required value={f.code} onChange={set('code')} autoFocus /></div>}
          <Alert>{err}{/staff account/i.test(err) && <> <Link className="font-medium underline" to="/staff">Go to Staff sign-in →</Link></>}</Alert>
          <Button className="w-full" type="submit">{sent ? 'Verify & continue' : 'Email me a code'}</Button>
        </form>
      </Card>
    </div>
  );
}
