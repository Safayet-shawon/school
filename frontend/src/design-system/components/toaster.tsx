'use client';

import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { useEffect } from 'react';
import { Toaster as Sonner, toast } from 'sonner';

export { toast };

interface ToasterProps {
  label: string;
  closeLabel: string;
  onReady: () => void;
}

/** Loaded by toast.tsx when it is needed. */
export default function LoadedToaster({ label, closeLabel, onReady }: ToasterProps) {
  // Runs after the list below has begun to listen.
  useEffect(onReady, [onReady]);
  return (
    <Sonner
      position="bottom-right"
      containerAriaLabel={label}
      closeButton
      duration={6000}
      mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
      icons={{
        success: <CircleCheck className="size-5 text-success" aria-hidden />,
        error: <CircleAlert className="size-5 text-danger" aria-hidden />,
        info: <Info className="size-5 text-primary" aria-hidden />,
      }}
      toastOptions={{
        closeButtonAriaLabel: closeLabel,
        style: {
          fontFamily: 'inherit',
          color: 'var(--ink)',
          background: 'var(--surface)',
          borderColor: 'var(--line)',
          borderRadius: '12px',
          fontSize: '0.9375rem',
        },
      }}
    />
  );
}
