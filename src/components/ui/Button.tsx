import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent-600 text-white shadow-xs hover:bg-accent-500 dark:bg-accent-500 dark:shadow-none dark:hover:bg-accent-400',
  secondary: 'bg-white text-gray-900 shadow-xs inset-ring inset-ring-gray-300 hover:bg-gray-50 dark:bg-white/10 dark:text-white dark:shadow-none dark:inset-ring-white/5 dark:hover:bg-white/20',
  ghost: 'text-gray-700 hover:bg-gray-900/5 dark:text-gray-200 dark:hover:bg-white/10',
  danger: 'bg-red-600 text-white shadow-xs hover:bg-red-500 dark:bg-red-500 dark:shadow-none dark:hover:bg-red-400',
  link: 'text-accent-600 underline-offset-4 hover:underline dark:text-accent-400',
};
const SIZE: Record<Size, string> = { sm: 'min-h-8 rounded-md px-2.5 text-sm', md: 'min-h-10 rounded-md px-3.5 text-sm', lg: 'min-h-16 rounded-2xl px-6 text-lg' };

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-50',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500',
        variant === 'link' ? 'min-h-0 px-0 text-sm' : SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    />
  );
}
