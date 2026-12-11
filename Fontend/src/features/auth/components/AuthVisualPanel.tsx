import { BookOpen, Languages, Route } from 'lucide-react';
import { Link } from 'react-router-dom';

const learningAnchors = [
  { icon: BookOpen, label: 'Bài học theo cấp độ' },
  { icon: Languages, label: 'Từ vựng và ngữ pháp' },
  { icon: Route, label: 'Lộ trình học cá nhân' },
];

export function AuthVisualPanel() {
  return (
    <aside className="auth-visual-panel" aria-labelledby="auth-visual-title">
      <Link className="auth-brand" to="/login" aria-label="ZhongWenHub — trang đăng nhập">
        <span className="auth-brand-mark" aria-hidden="true">中</span>
        <span>ZhongWenHub</span>
      </Link>

      <div className="auth-visual-content">
        <p className="auth-visual-kicker">HỌC TIẾNG TRUNG TỪNG BƯỚC</p>
        <h2 id="auth-visual-title">学习<br />mỗi ngày.</h2>
        <p className="auth-visual-description">
          Một không gian học tập được tổ chức theo cấp độ, để bạn dễ tìm bài học
          và tiếp tục đúng chỗ đang học.
        </p>
        <ul className="auth-visual-features">
          {learningAnchors.map(({ icon: Icon, label }) => (
            <li key={label}><Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span></li>
          ))}
        </ul>
      </div>

      <p className="auth-visual-footer">中文 · TIẾNG TRUNG · ZHONGWENHUB</p>
    </aside>
  );
}
