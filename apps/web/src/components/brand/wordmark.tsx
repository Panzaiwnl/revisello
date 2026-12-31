import { cn } from '@/lib/utils';

interface WordmarkProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'text-[1.125rem]',
  md: 'text-[1.375rem]',
  lg: 'text-[1.75rem]',
} as const;

export function Wordmark({ compact = false, size = 'md', className }: WordmarkProps) {
  return (
    <span
      className={cn(
        'inline-flex select-none items-baseline font-display font-bold leading-none tracking-[-0.04em] text-foreground',
        SIZE_CLASSES[size],
        className,
      )}
      aria-label="Revisello"
    >
      <span>{compact ? 'r' : 'revisello'}</span>
      <span className="text-primary" aria-hidden="true">
        .
      </span>
    </span>
  );
}
