import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Eye, EyeOff } from 'lucide-react';
import type { UserListItem } from '../types/user.types';
import './a03-detail.css';
import { generateSecureRandomPassword } from '../services/user.service';

export interface ResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserListItem | null;
  onConfirm: (userId: string, newPassword: string, confirmPassword: string) => Promise<void>;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  onClose,
  user,
  onConfirm,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
      setShowPassword(false);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const isSoleAdmin = user.email.toLowerCase() === 'admin@gmail.com';

  const handleGeneratePassword = () => {
    const pwd = generateSecureRandomPassword();
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setShowPassword(true);
    setError(null);
  };

  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasDigit = /[0-9]/.test(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const isValid = hasMinLength && hasUpper && hasLower && hasDigit && isMatch && !isSoleAdmin;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirm(user.id, newPassword, confirmPassword);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return <div className="a03-overlay" role="presentation"><div className="a03-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-password-title"><header><div><p className="a03-eyebrow">BẢO MẬT</p><h2 id="reset-password-title">Đặt lại mật khẩu</h2><span>{user.name} · {user.email}</span></div><button type="button" className="a03-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button></header><form onSubmit={handleSubmit}><div className="a03-dialog-body">{isSoleAdmin && <p className="a03-notice">Tài khoản quản trị viên hệ thống sử dụng luồng bảo mật riêng.</p>}{error && <p className="a03-notice" role="alert">{error}</p>}<button type="button" className="a03-button" onClick={handleGeneratePassword} disabled={isSoleAdmin || isSubmitting}>Tạo mật khẩu ngẫu nhiên</button><label className="a03-field">Mật khẩu mới<div className="a03-password"><input type={showPassword ? 'text' : 'password'} value={newPassword} onChange={event => setNewPassword(event.target.value)} disabled={isSoleAdmin || isSubmitting} autoComplete="new-password" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label><label className="a03-field">Xác nhận mật khẩu<input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} disabled={isSoleAdmin || isSubmitting} autoComplete="new-password" /></label><p className="a03-secondary">Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số. Mật khẩu nhập lại phải trùng khớp.</p></div><footer><button type="button" className="a03-button" onClick={onClose}>Hủy</button><button type="submit" className="a03-button a03-primary" disabled={!isValid || isSubmitting}>{isSubmitting ? 'Đang xử lý…' : 'Đặt lại mật khẩu'}</button></footer></form></div></div>;
};

export default ResetPasswordModal;
