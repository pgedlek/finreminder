import { useEffect, useRef, type ReactNode } from "react";

/** A native dialog: bottom sheet on a phone, centred window on a computer. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet">
        <header><h2>{title}</h2><button type="button" className="quiet" onClick={onClose}>Close</button></header>
        {children}
      </div>
    </dialog>
  );
}
