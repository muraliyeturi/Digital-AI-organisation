import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api, session } from '@/lib/api';
import { Card, Badge, Button, Empty } from '@/components/ui';

export default function Portal() {
  const [projects, setProjects] = useState(null);
  useEffect(() => { api('/portal/projects').then(setProjects).catch(() => setProjects([])); }, []);
  if (session.get()?.user?.role !== 'customer') return <Navigate to="/login" />;
  return (
    <div className="container-x space-y-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My projects</h1>
        <Link to="/"><Button variant="outline">Start a new project</Button></Link>
      </div>
      {projects?.length === 0 && <Card><Empty>No projects yet. Use the chat on the home page to describe your site.</Empty></Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {projects?.map((p) => (
          <Link key={p.id} to={`/portal/${p.id}`}>
            <Card className="p-5 transition hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div><p className="font-semibold">{p.title}</p><p className="text-sm text-slate-500">Stage {p.stage}: {p.stageName}</p></div>
                {p.waiting > 0 ? <Badge variant="amber">Needs your review</Badge> : <Badge variant={p.status === 'active' ? 'green' : 'gray'}>{p.status}</Badge>}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
