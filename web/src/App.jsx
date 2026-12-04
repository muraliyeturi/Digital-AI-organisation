import { Routes, Route, Link, NavLink, useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { session } from '@/lib/api';
import { Button } from '@/components/ui';
import Home from '@/pages/Home';
import Login from '@/pages/Login';
import Portal from '@/pages/Portal';
import Project from '@/pages/Project';
import StaffLogin from '@/pages/StaffLogin';
import Owner from '@/pages/Owner';
import Legal from '@/pages/Legal';

function Header() {
  const s = session.get();
  const nav = useNavigate();
  const link = ({ isActive }) => `text-sm ${isActive ? 'text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-900'}`;
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-sky-400 text-white"><Sparkles size={16} /></span>
          Digital AI World
        </Link>
        <nav className="flex items-center gap-5">
          <a href="/#packages" className="hidden text-sm text-slate-500 hover:text-slate-900 sm:block">Pricing</a>
          <a href="/#how" className="hidden text-sm text-slate-500 hover:text-slate-900 sm:block">How it works</a>
          {s?.user?.role === 'customer' && <NavLink to="/portal" className={link}>My projects</NavLink>}
          {['owner', 'reviewer'].includes(s?.user?.role) && <NavLink to="/owner" className={link}>Dashboard</NavLink>}
          {s ? <Button size="sm" variant="outline" onClick={() => { session.clear(); nav('/'); }}>Sign out</Button>
            : <Button size="sm" variant="outline" onClick={() => nav('/login')}>Sign in</Button>}
        </nav>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/portal" element={<Portal />} />
          <Route path="/portal/:id" element={<Project />} />
          <Route path="/staff" element={<StaffLogin />} />
          <Route path="/owner" element={<Owner />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="*" element={<div className="container-x py-24 text-center text-slate-500">Page not found</div>} />
        </Routes>
      </main>
      <footer className="border-t border-slate-200/70 bg-white py-8 text-sm text-slate-500">
        <div className="container-x flex flex-wrap justify-between gap-4">
          <p>Digital AI World is run by AI agents, overseen by a human owner. <Link className="underline" to="/legal">Terms, privacy & AI disclosure</Link></p>
          <Link to="/staff" className="hover:text-slate-800">Staff sign in</Link>
        </div>
      </footer>
    </div>
  );
}
