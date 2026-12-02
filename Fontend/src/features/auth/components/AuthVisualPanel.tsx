import { BookOpen, Languages, GraduationCap } from 'lucide-react';

export function AuthVisualPanel() {
  return <aside className="auth-visual-panel" aria-label="ZhongWenHub">
    <div className="auth-brand"><span className="auth-brand-mark">中</span><span>ZhongWenHub</span></div>
    <div className="auth-visual-content"><span className="auth-visual-kicker">HỌC TIẾNG TRUNG THEO CÁCH CỦA BẠN</span><h2>Kiến thức vững.<br/>Lộ trình rõ ràng.</h2><p>Từ bài học đầu tiên đến mục tiêu HSK, mọi thứ bạn cần đều ở một nơi.</p><div className="auth-visual-features"><span><BookOpen size={18}/> Bài học có hệ thống</span><span><Languages size={18}/> Luyện tập mỗi ngày</span><span><GraduationCap size={18}/> Theo dõi tiến bộ</span></div></div>
    <small>ZHONGWENHUB · HỌC TIẾNG TRUNG</small>
  </aside>;
}
