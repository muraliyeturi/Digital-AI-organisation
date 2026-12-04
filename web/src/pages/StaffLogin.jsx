import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, session } from '@/lib/api';
import { Button, Card, Input, Label, Alert } from '@/components/ui';

export default function StaffLogin() {
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [demo, setDemo] = useState([]);
  useEffect(() => { api('/auth/demo-accounts').then(setDemo).catch(() => setDemo([])); }, []);
  async function submit(e) {
    e.preventDefault(); setErr('');
    try { const r = await api('/auth/staff', { method: 'POST', body: f }); session.set(r); nav('/owner'); } catch (e2) { setErr(e2.message); }
  }
  return (
    <div className="container-x grid min-h-[70vh] place-items-center py-12">
      <Card className="w-full max-w-sm p-6">
        <h1 className="mb-5 text-xl font-semibold">Owner & reviewer sign in</h1>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1"><Label htmlFor="se">Email</Label><Input id="se" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="sp">Password</Label><Input id="sp" type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          <Alert>{err}</Alert>
          <Button className="w-full" type="submit">Sign in</Button>
        </form>
        {demo.length > 0 && (
          <div className="mt-5 space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Test mode accounts</p>
            {demo.map((d) => (
              <button key={d.email} type="button" onClick={() => setF({ email: d.email, password: d.password })}
                className="flex w-full justify-between rounded-lg bg-white px-3 py-2 text-left hover:bg-amber-100">
                <span><span className="capitalize">{d.role}</span>: {d.email}</span><span className="font-mono">{d.password}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
