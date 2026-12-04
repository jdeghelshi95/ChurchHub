import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

// Form controls in the Tailwind UI style: a crisp outline that turns the accent colour on focus.
// They stay at least 40px tall so they're easy to tap on a phone.
const control =
  'block min-w-0 rounded-md bg-white px-3 py-1.5 text-base text-gray-900 outline-1 -outline-offset-1 outline-gray-300 placeholder:text-gray-400 ' +
  'focus:outline-2 focus:-outline-offset-2 focus:outline-accent-600 sm:text-sm/6 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:placeholder:text-gray-500 dark:focus:outline-accent-500';

/** Full width unless the caller gives a width of its own, like w-20. */
const width = (className?: string) => (/(^|\s)w-/.test(className || '') ? '' : 'w-full');

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, width(className), 'min-h-10', className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'w-full', 'min-h-28', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, width(className), 'min-h-10 appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8 dark:*:bg-gray-800', className)} style={{ backgroundImage: CHEVRON }} {...rest}>
      {children}
    </select>
  );
}
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 7.5 5 5 5-5'/%3E%3C/svg%3E")`;

/** A label above a control, with an optional hint below. */
export function Field({ label, hint, htmlFor, children }: { label: ReactNode; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <label htmlFor={htmlFor} className="block text-sm/6 font-medium text-gray-900 dark:text-white">{label}</label>
      {children}
      {hint && <p className="-mt-0.5 text-sm/6 text-gray-500 dark:text-gray-400">{hint}</p>}
    </div>
  );
}

/** A checkbox with its label, in the Tailwind UI style. */
export function Checkbox({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cn('inline-flex min-h-9 cursor-pointer items-center gap-3 text-sm/6 text-gray-900 dark:text-gray-200', className)}>
      <span className="group grid size-4 shrink-0 grid-cols-1">
        <input type="checkbox" {...rest}
          className="col-start-1 row-start-1 appearance-none rounded-sm border border-gray-300 bg-white checked:border-accent-600 checked:bg-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:border-gray-300 disabled:bg-gray-100 dark:border-white/10 dark:bg-white/5 dark:checked:border-accent-500 dark:checked:bg-accent-500 forced-colors:appearance-auto" />
        <svg fill="none" viewBox="0 0 14 14" aria-hidden="true" className="pointer-events-none col-start-1 row-start-1 size-3.5 self-center justify-self-center stroke-white group-has-disabled:stroke-gray-950/25">
          <path d="M3 8L6 11L11 3.5" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="opacity-0 group-has-checked:opacity-100" />
        </svg>
      </span>
      {label}
    </label>
  );
}

/** An on/off switch with its label and an optional line of explanation, for settings. */
export function Switch({ label, description, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-center justify-between gap-4', className)}>
      <span className="min-w-0">
        <span className="block text-sm/6 font-medium text-gray-900 dark:text-white">{label}</span>
        {description && <span className="block text-sm/6 text-gray-500 dark:text-gray-400">{description}</span>}
      </span>
      <span className="group relative inline-flex w-11 shrink-0 rounded-full bg-gray-200 p-0.5 inset-ring inset-ring-gray-900/5 outline-offset-2 outline-accent-600 transition-colors duration-200 ease-in-out has-checked:bg-accent-600 has-focus-visible:outline-2 dark:bg-white/5 dark:inset-ring-white/10 dark:outline-accent-500 dark:has-checked:bg-accent-500">
        <span className="size-5 rounded-full bg-white shadow-xs ring-1 ring-gray-900/5 transition-transform duration-200 ease-in-out group-has-checked:translate-x-5" />
        <input type="checkbox" role="switch" {...rest} className="absolute inset-0 size-full cursor-pointer appearance-none focus:outline-hidden" />
      </span>
    </label>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{children}</p> : null;
}
