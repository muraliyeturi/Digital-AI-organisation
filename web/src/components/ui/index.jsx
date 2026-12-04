import { forwardRef } from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/* shadcn/ui-style primitives (Tailwind + cva), light theme */
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
        secondary: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
        outline: 'border border-slate-200 bg-white hover:bg-slate-50',
        ghost: 'hover:bg-slate-100',
        destructive: 'bg-rose-500 text-white hover:bg-rose-600',
        success: 'bg-emerald-500 text-white hover:bg-emerald-600',
      },
      size: { default: 'h-10 px-4', sm: 'h-8 px-3 text-xs', lg: 'h-12 px-6 text-base' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
export const Button = forwardRef(({ className, variant, size, ...p }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...p} />
));

export const Card = ({ className, ...p }) => <div className={cn('rounded-2xl border border-slate-200/70 bg-white shadow-soft', className)} {...p} />;
export const CardHeader = ({ className, ...p }) => <div className={cn('p-5 pb-2', className)} {...p} />;
export const CardTitle = ({ className, ...p }) => <h3 className={cn('font-semibold text-slate-900', className)} {...p} />;
export const CardDescription = ({ className, ...p }) => <p className={cn('text-sm text-slate-500', className)} {...p} />;
export const CardContent = ({ className, ...p }) => <div className={cn('p-5 pt-2', className)} {...p} />;

const badgeVariants = cva('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', {
  variants: {
    variant: {
      default: 'bg-brand-50 text-brand-700',
      green: 'bg-emerald-50 text-emerald-700',
      amber: 'bg-amber-50 text-amber-700',
      red: 'bg-rose-50 text-rose-700',
      gray: 'bg-slate-100 text-slate-600',
      sky: 'bg-sky-50 text-sky-700',
    },
  },
  defaultVariants: { variant: 'default' },
});
export const Badge = ({ className, variant, ...p }) => <span className={cn(badgeVariants({ variant }), className)} {...p} />;

const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500';
export const Input = forwardRef(({ className, ...p }, ref) => <input ref={ref} className={cn(field, 'h-10', className)} {...p} />);
export const Textarea = forwardRef(({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, 'min-h-20', className)} {...p} />);
export const Select = forwardRef(({ className, ...p }, ref) => <select ref={ref} className={cn(field, 'h-10', className)} {...p} />);
export const Label = ({ className, ...p }) => <label className={cn('text-sm font-medium text-slate-700', className)} {...p} />;

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {tabs.map(([key, text]) => (
        <button key={key} role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={cn('rounded-lg px-3 py-1.5 text-sm font-medium transition', value === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Alert({ variant = 'error', children }) {
  if (!children) return null;
  return <div role="alert" className={cn('rounded-xl px-3 py-2 text-sm', variant === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')}>{children}</div>;
}

export const Empty = ({ children }) => <p className="py-6 text-center text-sm text-slate-400">{children}</p>;
