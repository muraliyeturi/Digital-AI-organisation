import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, Textarea, Input, Alert } from '@/components/ui';

/** Approve / Request changes / Decline — only rendered in human interfaces. */
export default function GateActions({ gate, endpoint, needsOtp, canDecline, extra, onDone, children }) {
  const [comment, setComment] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function decide(decision) {
    setBusy(true); setErr('');
    try {
      await api(`${endpoint}/${gate.id}/decide`, { method: 'POST', body: { decision, comment, otp: otp || undefined, ...(extra?.() || {}) } });
      onDone?.();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function sendCode() {
    try { await api('/auth/action-code', { method: 'POST' }); setSent(true); } catch (e) { setErr(e.message); }
  }

  return (
    <div className="space-y-3">
      {children}
      <Textarea placeholder="Comment (required when requesting changes)" value={comment} onChange={(e) => setComment(e.target.value)} />
      {needsOtp && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          This approval needs a one-time code sent to your email.
          <Button size="sm" variant="outline" onClick={sendCode}>{sent ? 'Resend code' : 'Send code'}</Button>
          <Input className="w-32" placeholder="6-digit code" value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" />
        </div>
      )}
      <Alert>{err}</Alert>
      <div className="flex flex-wrap gap-2">
        <Button variant="success" disabled={busy} onClick={() => decide('approve')}>Approve</Button>
        <Button variant="outline" disabled={busy} onClick={() => decide('changes')}>Request changes</Button>
        {canDecline && <Button variant="ghost" className="text-rose-600" disabled={busy} onClick={() => decide('decline')}>Decline</Button>}
      </div>
    </div>
  );
}
