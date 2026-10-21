import { useEffect, useRef, useState } from 'react';

export default function Popover({ trigger, children, align = 'right', label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="popover-wrap" ref={ref}>
      <button className={`icon-btn ${open ? 'active' : ''}`} onClick={() => setOpen((o) => !o)} aria-label={label} title={label} aria-expanded={open}>
        {trigger}
      </button>
      {open && (
        <div className={`popover glass align-${align}`} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
