'use client';

import React from 'react';

interface FilterChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Pieza única para categorías, género y filtros avanzados.
 * El estado se comunica con aria-pressed y con contraste, no solo con color.
 */
export default function FilterChip({
  active = false,
  size = 'md',
  className = '',
  children,
  ...props
}: FilterChipProps) {
  const sizeClass =
    size === 'sm' ? 'min-h-9 px-3 text-[11px]' : 'min-h-10 px-3.5 text-[12px]';

  return (
    <button
      type="button"
      aria-pressed={active}
      className={[
        'mm-tap inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border font-semibold tracking-[0.01em] transition-[background-color,border-color,color,transform] duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40',
        sizeClass,
        active
          ? 'border-ink bg-ink text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
          : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:bg-surface-subtle dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}
