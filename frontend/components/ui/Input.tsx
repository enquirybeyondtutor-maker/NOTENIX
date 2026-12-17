"use client";
import { Children, cloneElement, forwardRef, isValidElement, useId } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "w-full bg-white border border-line rounded-lg px-3.5 py-2.5 text-sm text-ink",
        "placeholder:text-ink-subtle transition-all outline-none",
        "focus:border-brand-500 focus:ring-4 focus:ring-brand-600/10",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "w-full bg-white border border-line rounded-lg px-3.5 py-2.5 text-sm text-ink",
        "transition-all outline-none appearance-none cursor-pointer",
        "focus:border-brand-500 focus:ring-4 focus:ring-brand-600/10",
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = "Select";

/**
 * A labelled form field. With a single control as its child, the label is tied to it
 * (htmlFor/id), and the hint or error is announced with it (aria-describedby), so clicking
 * the label focuses the control and screen readers read the field's name and help.
 */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const auto = useId();
  const only = Children.count(children) === 1 && isValidElement(children) ? (children as React.ReactElement<any>) : null;
  const id: string = only?.props.id || `f${auto.replace(/:/g, "")}`;
  const helpId = error || hint ? `${id}-help` : undefined;
  const control = only
    ? cloneElement(only, {
        id,
        "aria-describedby": [only.props["aria-describedby"], helpId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : only.props["aria-invalid"],
      })
    : children;
  return (
    <div className="space-y-1.5">
      {label && <label htmlFor={only ? id : undefined} className="block text-sm font-medium text-ink">{label}</label>}
      {control}
      {error ? (
        <p id={helpId} className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p id={helpId} className="text-xs text-ink-subtle">{hint}</p>
      ) : null}
    </div>
  );
}
