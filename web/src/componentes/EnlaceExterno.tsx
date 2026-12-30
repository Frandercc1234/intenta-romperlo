import type { ReactNode } from "react";

interface Props {
  href: string;
  /** «Se abre en otra pestaña», para quien no lo ve. */
  aviso: string;
  describe?: string;
  children: ReactNode;
}

/** Abre en otra pestaña para no perder el ataque que está en pantalla. */
export function EnlaceExterno({ href, aviso, describe, children }: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-describedby={describe}
      className="inline-flex min-h-11 items-center underline"
    >
      {children}
      <span className="sr-only"> {aviso}</span>
    </a>
  );
}
