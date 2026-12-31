import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface ModalPortalProps {
  children: React.ReactNode;
  open?: boolean;
  onClose?: () => void;
}

export const ModalPortal: React.FC<ModalPortalProps> = ({ children, open = true, onClose }) => {
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};
