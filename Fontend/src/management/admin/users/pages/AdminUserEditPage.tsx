import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type { HskLevelCode, UpdateUserDTO, UserDetail, UserRole, UserStatus } from '../types/user.types';
import { adminUserService } from '../services/user.service';
import { ToastNotification, type ToastMessage } from '../../../shared/components';
import '../components/user-management.css';
import '../components/a03-detail.css';

const HSK_OPTIONS: HskLevelCode[] = [
  'HSK 1',
  'HSK 2',
  'HSK 3',
  'HSK 4',
  'HSK 5',
  'HSK 6',
  'HSK 7–9',
];

const STATUS_OPTIONS: Array<{ value: UserStatus; label: string }> = [
  { value: 'ACTIVE', label: 'Đang hoạt động (ACTIVE)' },
  { value: 'PENDING', label: 'Chờ xác thực (PENDING)' },
  { value: 'INACTIVE', label: 'Ngưng hoạt động (INACTIVE)' },
  { value: 'LOCKED', label: 'Bị khóa (LOCKED)' },
];

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; desc: string }> = [
  { value: 'STUDENT', label: 'Học viên (STUDENT)', desc: 'Học viên học tiếng Trung trên hệ thống' },
  { value: 'TEACHER', label: 'Giáo viên (TEACHER)', desc: 'Giáo viên giảng dạy, tạo bài tập' },
  { value: 'CONTENT_MANAGER', label: 'Quản lý nội dung (CONTENT_MANAGER)', desc: 'Biên tập học liệu, từ vựng, bài học' },
  { value: 'SUPPORT', label: 'Hỗ trợ viên (SUPPORT)', desc: 'Chăm sóc học viên và hỗ trợ kỹ thuật' },
  { value: 'ADMIN', label: 'Quản trị viên (ADMIN)', desc: 'Toàn quyền quản trị hệ thống' },
];

const isSoleAdmin = (email: string) => {
  return email.trim().toLowerCase() === 'admin@gmail.com';
};

export const AdminUserEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [user, setUser] = useState<UserDetail | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form State - Always initialized cleanly per ID
  const [formData, setFormData] = useState<UpdateUserDTO>({
    name: '',
    email: '',
    hskLevel: 'HSK 1',
    status: 'ACTIVE',
    role: 'STUDENT',
    phone: '',
    notes: '',
  });

  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Fetch exactly the user belonging to this URL :id
  const fetchUserData = useCallback(async () => {
    if (!id) {
      setLoadError('Mã người dùng không hợp lệ.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    setSaveError(null);
    setFormErrors({});

    try {
      const data = await adminUserService.getUserDetailAsync(id);
      // Verify loaded user matches the route param ID strictly
      if (data.id !== id) {
        throw new Error('Dữ liệu người dùng trả về không khớp với mã yêu cầu.');
      }

      setUser(data);
      // Synchronize form fields strictly with the loaded user
      setFormData({
        name: data.name,
        email: data.email,
        hskLevel: data.hskLevel || 'HSK 1',
        status: data.status,
        role: data.role || (data.roles && data.roles[0]) || 'STUDENT',
        phone: data.phone || '',
        notes: data.notes || '',
      });
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải thông tin người dùng từ máy chủ.');
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const validate = (): boolean => {
    const errors: { [key: string]: string } = {};

    if (!formData.name.trim()) {
      errors.name = 'Họ và tên là bắt buộc.';
    } else if (formData.name.trim().length < 2) {
      errors.name = 'Họ và tên phải có ít nhất 2 ký tự.';
    }

    if (!formData.email.trim()) {
      errors.email = 'Địa chỉ email là bắt buộc.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Địa chỉ email không đúng định dạng.';
    }

    // Security Guard: Prevent assigning ADMIN role to other users
    if (user && !isSoleAdmin(user.email) && formData.role === 'ADMIN') {
      errors.role = 'Hệ thống chỉ duy trì một tài khoản Quản trị viên duy nhất (admin@gmail.com). Không thể cấp vai trò ADMIN cho tài khoản khác.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !user) return;
    if (!validate()) return;

    setIsSaving(true);
    setSaveError(null);

    try {
      const updated = await adminUserService.updateUser(id, {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        hskLevel: formData.hskLevel,
        status: formData.status,
        role: formData.role,
        roles: formData.role ? [formData.role] : user.roles,
        phone: formData.phone?.trim() || undefined,
        notes: formData.notes?.trim() || undefined,
      });

      setToast({
        type: 'success',
        message: `Đã cập nhật thông tin tài khoản ${updated.name} thành công!`,
      });

      // Navigate back to the detail page of the updated user after short delay
      setTimeout(() => {
        navigate(`/management/admin/users/${id}`);
      }, 600);
    } catch (err: any) {
      setSaveError(err?.message || 'Không thể lưu thay đổi người dùng.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="user-management-container" style={{ padding: '40px 0', textAlign: 'center' }}>
        <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
        <p style={{ color: 'var(--muted)', fontSize: '14px' }}>Đang tải biểu mẫu chỉnh sửa người dùng...</p>
      </div>
    );
  }

  if (loadError || !user) {
    return (
      <div className="user-management-container">
        <button
          type="button"
          className="ds-btn ds-btn-outline ds-btn-sm"
          onClick={() => navigate('/management/admin/users')}
          style={{ width: 'fit-content' }}
        >
          <ArrowLeft size={16} style={{ marginRight: '6px' }} />
          Quay lại danh sách
        </button>

        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 'var(--radius-lg)',
            padding: '24px',
            textAlign: 'center',
            marginTop: '16px',
          }}
        >
          <AlertCircle size={36} style={{ color: '#dc2626', margin: '0 auto 10px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#991b1b', margin: '0 0 6px' }}>
            Lỗi tải dữ liệu người dùng
          </h3>
          <p style={{ fontSize: '13px', color: '#7f1d1d', margin: '0 0 16px' }}>
            {loadError || 'Không thể tìm thấy tài khoản tương ứng với mã định danh trong URL.'}
          </p>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => navigate('/management/admin/users')}
          >
            Quay lại danh sách người dùng
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = isSoleAdmin(user.email);

  return <div className="a03-page a03-edit-page">
    <header className="a03-heading"><div><button type="button" className="a03-back" onClick={() => navigate(`/management/admin/users/${id}`)}><ArrowLeft size={16} /> Chi tiết người dùng</button><p className="a03-eyebrow">CHỈNH SỬA TÀI KHOẢN</p><h1>{user.name}</h1><p className="a03-secondary">{user.email} · {user.id}</p></div><div className="a03-heading-actions"><button type="button" className="a03-button" onClick={() => navigate(`/management/admin/users/${id}`)} disabled={isSaving}>Hủy bỏ</button><button type="button" className="a03-button a03-primary" onClick={handleSubmit} disabled={isSaving}><Save size={16} />{isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div></header>
    {saveError && <div className="a03-notice" role="alert"><AlertCircle size={18} /><span>{saveError}</span></div>}
    <form className="a03-edit-form" onSubmit={handleSubmit}>
      <section className="a03-section"><div className="a03-section-head"><h2>Thông tin cá nhân</h2></div><div className="a03-form-grid">
        <label className="a03-field">Họ và tên <span>*</span><input type="text" value={formData.name} onChange={event => setFormData({ ...formData, name: event.target.value })} disabled={isSaving} required />{formErrors.name && <small role="alert">{formErrors.name}</small>}</label>
        <label className="a03-field">Địa chỉ email <span>*</span><input type="email" value={formData.email} onChange={event => setFormData({ ...formData, email: event.target.value })} disabled={isSaving || isAdmin} required />{isAdmin && <em>Email của quản trị viên hệ thống không thể thay đổi.</em>}{formErrors.email && <small role="alert">{formErrors.email}</small>}</label>
        <label className="a03-field">Số điện thoại<input type="text" value={formData.phone || ''} onChange={event => setFormData({ ...formData, phone: event.target.value })} disabled={isSaving} /></label>
        <label className="a03-field">Trình độ HSK<select value={formData.hskLevel} onChange={event => setFormData({ ...formData, hskLevel: event.target.value as HskLevelCode })} disabled={isSaving}>{HSK_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}</select></label>
      </div></section>
      <section className="a03-section"><div className="a03-section-head"><h2>Quyền và trạng thái</h2></div><div className="a03-form-grid">
        <label className="a03-field">Vai trò hệ thống <span>*</span><select value={formData.role || 'STUDENT'} onChange={event => setFormData({ ...formData, role: event.target.value as UserRole })} disabled={isSaving || isAdmin}>{ROLE_OPTIONS.map(option => <option key={option.value} value={option.value} disabled={option.value === 'ADMIN' && !isAdmin}>{option.label}</option>)}</select>{isAdmin && <em>Vai trò ADMIN được giữ cho tài khoản quản trị viên hệ thống.</em>}{formErrors.role && <small role="alert">{formErrors.role}</small>}</label>
        <label className="a03-field">Trạng thái tài khoản <span>*</span><select value={formData.status} onChange={event => setFormData({ ...formData, status: event.target.value as UserStatus })} disabled={isSaving || isAdmin}>{STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{isAdmin && <em>Tài khoản quản trị viên hệ thống luôn ở trạng thái hoạt động.</em>}</label>
      </div></section>
      <section className="a03-section"><div className="a03-section-head"><h2>Ghi chú quản trị</h2></div><label className="a03-field">Ghi chú nội bộ<textarea value={formData.notes || ''} onChange={event => setFormData({ ...formData, notes: event.target.value })} disabled={isSaving} rows={4} /></label></section>
      <div className="a03-form-actions"><button type="button" className="a03-button" onClick={() => navigate(`/management/admin/users/${id}`)} disabled={isSaving}>Hủy bỏ</button><button type="submit" className="a03-button a03-primary" disabled={isSaving}><Save size={16} /> {isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div>
    </form><ToastNotification toast={toast} onClose={() => setToast(null)} />
  </div>;
};

export default AdminUserEditPage;
