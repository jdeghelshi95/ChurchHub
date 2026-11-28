import { useEffect, useState } from 'react';
import { Button, type ButtonProps } from './Button';

/** A button for actions that are hard to undo: the first tap asks, the second tap does it. */
export function ConfirmButton({ confirmLabel = 'Tap again to confirm', onConfirm, children, ...rest }: Omit<ButtonProps, 'onClick'> & { confirmLabel?: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  // Disarm after a few seconds, so a stray tap later doesn't go through.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button {...rest} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirmLabel : children}
    </Button>
  );
}
