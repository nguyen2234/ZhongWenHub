import React from 'react';
import { Modal } from '../../../design-system';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy bỏ',
  isDestructive = false,
  isLoading = false,
  errorMessage,
  onConfirm,
  onCancel,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title}>
      <div style={{ padding: 'var(--space-2) 0' }}>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', margin: '0 0 var(--space-6) 0' }}>
          {message}
        </p>
        {errorMessage && <p role="alert" style={{ fontSize: 'var(--text-sm)', color: 'var(--danger)', margin: '0 0 var(--space-4)' }}>{errorMessage}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="ds-btn ds-btn-outline ds-btn-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            aria-busy={isLoading}
            className={`ds-btn ds-btn-sm ${isDestructive ? 'ds-btn-danger' : 'ds-btn-primary'}`}
          >
            {isLoading ? 'Đang xử lý…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};
