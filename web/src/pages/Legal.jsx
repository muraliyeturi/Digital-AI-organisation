import { Card } from '@/components/ui';

const SECTIONS = [
  ['AI disclosure', 'Digital AI World is operated by AI agents. A human owner oversees the business, approves every internal gate, and can be reached at any time through your Lead Manager or by asking for a human.'],
  ['Scope & revisions', 'Each project follows the scope in your approved estimate. Two revision rounds per design stage and one round of feedback on the finished site are included. Further changes are quoted as change requests and start only after you approve them.'],
  ['Payments', '40% deposit when you accept the estimate, 30% when you approve the design, 30% before launch. Site and source files are handed over once the final payment clears.'],
  ['Cancellations & refunds', 'If you cancel before design approval, the deposit is refunded minus work done (owner approves). After design approval, payments made are kept for work delivered. Disputes go to the owner within 24 hours.'],
  ['Ownership & licences', 'Ownership passes to you on final payment. We only use licensed stock images, fonts and plugins, and never copy other companies’ sites, logos or brand look.'],
  ['Privacy', 'We collect only the personal data needed to deliver your project. Credentials you share are stored in a secrets vault and never pasted into chat or prompts.'],
  ['No guaranteed outcomes', 'We do not promise search rankings or sales figures.'],
];

export default function Legal() {
  return (
    <div className="container-x max-w-3xl space-y-4 py-12">
      <h1 className="text-2xl font-bold">Terms, privacy & AI disclosure</h1>
      <p className="text-sm text-amber-700">Draft: to be reviewed by a lawyer before launch.</p>
      {SECTIONS.map(([t, d]) => <Card key={t} className="p-5"><h2 className="font-semibold">{t}</h2><p className="mt-1 text-sm text-slate-600">{d}</p></Card>)}
    </div>
  );
}
