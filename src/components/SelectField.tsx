import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  sizeVariant?: 'default' | 'pagination';
  wrapperClassName?: string;
}

export const SelectField = React.forwardRef<HTMLSelectElement, SelectFieldProps>(
  ({ sizeVariant = 'default', wrapperClassName = '', className = '', children, ...props }, ref) => {
    const sizeClasses =
      sizeVariant === 'pagination'
        ? 'min-h-[36px] py-1 text-[15px] font-medium'
        : 'py-1.5 text-sm';

    return (
      <div className={`relative inline-flex items-center ${wrapperClassName}`.trim()}>
        <select
          ref={ref}
          {...props}
          className={`w-full max-w-full appearance-none bg-none rounded border border-[var(--border-default)] bg-[var(--bg-input)] pl-3 pr-9 ${sizeClasses} text-[var(--text-primary)] truncate cursor-pointer focus:border-[var(--accent-working)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-working)] disabled:cursor-not-allowed disabled:opacity-50 ${className}`.trim()}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        />
      </div>
    );
  }
);

SelectField.displayName = 'SelectField';
