"use client";

import type { ReactNode } from "react";

/** Botón de envío con confirmación explícita antes de una acción sensible. */
export function ConfirmSubmit({
  children,
  message,
  className,
  name,
  value,
}: {
  children: ReactNode;
  message: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
