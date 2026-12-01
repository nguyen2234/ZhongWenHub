import type { ConfirmDialogProps } from '../../../shared/components/ConfirmDialog';
import './a03-detail.css';

export function A03ConfirmDialog({ isOpen, title, message, confirmLabel = 'Xác nhận', cancelLabel = 'Hủy bỏ', isDestructive = false, onConfirm, onCancel }: ConfirmDialogProps) {
  if (!isOpen) return null;
  return <div className="a03-overlay" role="presentation"><div className="a03-dialog a03-confirm" role="alertdialog" aria-modal="true" aria-labelledby="a03-confirm-title" aria-describedby="a03-confirm-message"><header><div><p className="a03-eyebrow">XÁC NHẬN THAY ĐỔI</p><h2 id="a03-confirm-title">{title}</h2></div></header><div className="a03-dialog-body"><p id="a03-confirm-message" className="a03-confirm-message">{message}</p></div><footer><button type="button" className="a03-button" onClick={onCancel}>{cancelLabel}</button><button type="button" className={`a03-button ${isDestructive ? 'a03-danger' : 'a03-primary'}`} onClick={onConfirm}>{confirmLabel}</button></footer></div></div>;
}
