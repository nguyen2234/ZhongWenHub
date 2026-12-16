import React, { useEffect, useState } from 'react';
import { AlertCircle, Bell, Check, CheckCircle2, ChevronDown, Clock3, Globe2, LockKeyhole, Palette, RotateCcw, Save, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { adminOperationsService, type SystemSettings } from '../../services/admin-operations.service';
import './admin-system-settings.css';

type EditableSettings = Pick<SystemSettings, 'platformName' | 'contactEmail' | 'slogan' | 'defaultLanguage' | 'timezone' | 'systemNotice'>;
const editableKeys: (keyof EditableSettings)[] = ['platformName', 'contactEmail', 'slogan', 'defaultLanguage', 'timezone', 'systemNotice'];
const asEditable = (settings: SystemSettings): EditableSettings => ({
  platformName: settings.platformName ?? '', contactEmail: settings.contactEmail ?? '', slogan: settings.slogan ?? '',
  defaultLanguage: settings.defaultLanguage ?? 'vi-VN', timezone: settings.timezone ?? 'Asia/Ho_Chi_Minh', systemNotice: settings.systemNotice ?? '',
});
const formatUpdated = (value?: string) => {
  if (!value || Number.isNaN(Date.parse(value)) || Date.parse(value) <= 0) return 'Chưa có thông tin cập nhật';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
};

export const AdminSystemSettingsView: React.FC = () => {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [saved, setSaved] = useState<EditableSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [didSave, setDidSave] = useState(false);

  useEffect(() => {
    let active = true;
    adminOperationsService.getSystemSettings().then((result) => {
      if (!active) return;
      if (!result) { setLoadError('Không tải được cấu hình từ máy chủ. Hãy thử tải lại trang.'); return; }
      const normalized = asEditable(result);
      setSettings(result); setSaved(normalized);
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Không tải được cấu hình từ máy chủ.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const [form, setForm] = useState<EditableSettings | null>(null);
  useEffect(() => { if (saved) setForm(saved); }, [saved]);
  const dirty = Boolean(form && saved && editableKeys.some(key => form[key] !== saved[key]));
  const update = <K extends keyof EditableSettings>(key: K, value: EditableSettings[K]) => {
    setForm(previous => previous ? { ...previous, [key]: value } : previous);
    setDidSave(false); setSaveError(null);
  };
  const reset = () => { if (saved) setForm(saved); setDidSave(false); setSaveError(null); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || !settings || !dirty || saving) return;
    setSaving(true); setSaveError(null); setDidSave(false);
    try {
      const response = await adminOperationsService.updateSystemSettings({ ...settings, ...form });
      const normalized = asEditable(response);
      setSettings(response); setSaved(normalized); setForm(normalized); setDidSave(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Không thể lưu cấu hình lên máy chủ.');
    } finally { setSaving(false); }
  };

  return <div className="a09-settings">
    <div className="a09-settings__intro">
      <div><span className="a09-settings__eyebrow"><SlidersHorizontal size={14} /> KHÔNG GIAN CẤU HÌNH</span><h2>Cấu hình vận hành</h2><p>Thông tin dùng chung và các tuỳ chọn đang được API hỗ trợ chỉnh sửa.</p></div>
      <div className="a09-settings__updated"><Clock3 size={15} /><span>Cập nhật gần nhất<strong>{formatUpdated(settings?.lastUpdatedAt)}</strong></span></div>
    </div>

    {loadError && <div className="a09-settings__alert" role="alert"><AlertCircle size={18} /><div><strong>Không thể tải cài đặt</strong><span>{loadError}</span></div></div>}
    {saveError && <div className="a09-settings__alert" role="alert"><AlertCircle size={18} /><div><strong>Chưa lưu được thay đổi</strong><span>{saveError}</span></div></div>}

    {loading ? <div className="a09-settings__loading" aria-busy="true"><span className="sr-only" role="status">Đang tải cài đặt hệ thống</span><div className="a09-settings__skeleton a09-settings__skeleton--title" /><div className="a09-settings__skeleton-grid"><div className="a09-settings__skeleton"/><div className="a09-settings__skeleton"/></div><div className="a09-settings__skeleton a09-settings__skeleton--wide"/><div className="a09-settings__skeleton a09-settings__skeleton--wide"/></div>
      : loadError ? <div className="a09-settings__load-failed"><p>Các trường được giữ ẩn để tránh sửa trên dữ liệu mặc định.</p><button type="button" onClick={() => window.location.reload()}>Tải lại trang</button></div>
      : form && settings && <form className="a09-settings__form" onSubmit={submit}>
        <section className="a09-settings__section" aria-labelledby="a09-identity-title">
          <header className="a09-settings__section-head"><span className="a09-settings__section-icon"><Globe2 size={18}/></span><div><h3 id="a09-identity-title">Thông tin nền tảng</h3><p>Tên và địa chỉ liên hệ hiển thị trong các điểm chạm của ZhongWenHub.</p></div><span className="a09-settings__section-index">01</span></header>
          <div className="a09-settings__fields">
            <label className="a09-settings__field"><span>Tên thương hiệu</span><input required maxLength={120} value={form.platformName} onChange={e => update('platformName', e.target.value)} placeholder="Tên nền tảng" /></label>
            <label className="a09-settings__field"><span>Email liên hệ</span><input required type="email" maxLength={254} value={form.contactEmail} onChange={e => update('contactEmail', e.target.value)} placeholder="contact@example.com" /><small>Địa chỉ email liên hệ được lưu trong cấu hình hệ thống.</small></label>
            <label className="a09-settings__field a09-settings__field--full"><span>Slogan</span><input maxLength={240} value={form.slogan} onChange={e => update('slogan', e.target.value)} placeholder="Một câu ngắn giới thiệu nền tảng" /></label>
            <label className="a09-settings__field"><span>Ngôn ngữ mặc định</span><span className="a09-settings__select"><select value={form.defaultLanguage} onChange={e => update('defaultLanguage', e.target.value)}><option value="vi-VN">Tiếng Việt (vi-VN)</option><option value="zh-CN">简体中文 (zh-CN)</option><option value="en-US">English (en-US)</option></select><ChevronDown size={16}/></span></label>
            <label className="a09-settings__field"><span>Múi giờ hệ thống</span><span className="a09-settings__select"><select value={form.timezone} onChange={e => update('timezone', e.target.value)}><option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh · GMT+7</option><option value="Asia/Shanghai">Asia/Shanghai · GMT+8</option></select><ChevronDown size={16}/></span></label>
          </div>
        </section>

        <section className="a09-settings__section" aria-labelledby="a09-brand-title">
          <header className="a09-settings__section-head"><span className="a09-settings__section-icon"><Palette size={18}/></span><div><h3 id="a09-brand-title">Nhận diện thương hiệu</h3><p>Những phần giao diện và tài sản thương hiệu hiện chưa có API chỉnh sửa tại đây.</p></div><span className="a09-settings__section-index">02</span></header>
          <div className="a09-settings__brand-preview"><span className="a09-settings__brand-mark">中</span><div className="a09-settings__brand-copy"><span>NHẬN DIỆN ĐANG ÁP DỤNG</span><strong>{form.platformName || 'ZhongWenHub'}</strong><small>{form.slogan || 'Chưa thiết lập slogan'}</small></div><div className="a09-settings__brand-color"><i/><span>Burgundy<strong>#641c2b</strong></span></div><span className="a09-settings__status a09-settings__status--fixed"><LockKeyhole size={13}/>Cố định trong giao diện</span></div>
          <p className="a09-settings__note">Logo, màu chủ đạo và kiểu chữ được quản lý trong frontend. Tải lên hoặc đổi bộ nhận diện chưa được hỗ trợ qua API cài đặt.</p>
        </section>

        <section className="a09-settings__section" aria-labelledby="a09-security-title">
          <header className="a09-settings__section-head"><span className="a09-settings__section-icon"><ShieldCheck size={18}/></span><div><h3 id="a09-security-title">Bảo mật tài khoản & phiên</h3><p>Chính sách vận hành được thực thi ở tầng xác thực và máy chủ.</p></div><span className="a09-settings__section-index">03</span></header>
          <div className="a09-settings__policy-list">
            <div className="a09-settings__policy"><span className="a09-settings__policy-icon"><LockKeyhole size={16}/></span><div><strong>Giới hạn đăng nhập sai</strong><small>Số lần thử và thời gian khoá do ASP.NET Identity quản lý.</small></div><span className="a09-settings__status a09-settings__status--fixed">Cố định tại Backend · {settings.maxLoginAttempts} lần</span></div>
            <div className="a09-settings__policy"><span className="a09-settings__policy-icon"><Clock3 size={16}/></span><div><strong>Thời hạn phiên đăng nhập</strong><small>Thời lượng phiên/token được cấu hình phía dịch vụ xác thực.</small></div><span className="a09-settings__status a09-settings__status--fixed">Cố định tại Backend · {settings.sessionTimeoutMinutes} phút</span></div>
            <div className="a09-settings__policy"><span className="a09-settings__policy-icon"><ShieldCheck size={16}/></span><div><strong>Xác thực hai yếu tố (2FA)</strong><small>API cài đặt hiện chưa cung cấp khả năng cấu hình chính sách này.</small></div><span className="a09-settings__status a09-settings__status--unsupported">Chưa hỗ trợ</span></div>
          </div>
        </section>

        <section className="a09-settings__section" aria-labelledby="a09-notice-title">
          <header className="a09-settings__section-head"><span className="a09-settings__section-icon"><Bell size={18}/></span><div><h3 id="a09-notice-title">Thông báo hệ thống</h3><p>Nội dung thông báo chung có thể được cập nhật qua API.</p></div><span className="a09-settings__section-index">04</span></header>
          <label className="a09-settings__field"><span>Nội dung thông báo</span><textarea rows={4} maxLength={1000} value={form.systemNotice} onChange={e => update('systemNotice', e.target.value)} placeholder="Nhập thông báo hiển thị trong hệ thống"/><small className="a09-settings__count">{form.systemNotice.length}/1000 ký tự</small></label>
          <div className="a09-settings__maintenance"><div className="a09-settings__maintenance-icon"><LockKeyhole size={17}/></div><div><strong>Chế độ bảo trì</strong><p>Được điều khiển ở hạ tầng; API quản trị không hỗ trợ bật hoặc tắt từ trang này.</p></div><span className="a09-settings__status a09-settings__status--unsupported">Không khả dụng tại đây</span></div>
        </section>

        <footer className={`a09-settings__savebar${dirty ? ' a09-settings__savebar--dirty' : ''}`}>
          <div className="a09-settings__save-state" aria-live="polite">{dirty ? <><span className="a09-settings__dirty-dot"/><span><strong>Thay đổi chưa lưu</strong><small>Nhớ lưu để áp dụng cấu hình mới.</small></span></> : didSave ? <><CheckCircle2 size={19}/><span><strong>Đã lưu thành công</strong><small>Cấu hình hệ thống đã được cập nhật.</small></span></> : <><Check size={17}/><span><strong>Đã đồng bộ</strong><small>Không có thay đổi đang chờ.</small></span></>}</div>
          <div className="a09-settings__actions">{dirty && <button className="a09-settings__reset" type="button" onClick={reset} disabled={saving}><RotateCcw size={15}/>Hoàn tác</button>}<button className="a09-settings__submit" type="submit" disabled={!dirty || saving}>{saving ? <span className="a09-settings__spinner"/> : <Save size={16}/>}<span>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</span></button></div>
        </footer>
      </form>}
  </div>;
};
export default AdminSystemSettingsView;
