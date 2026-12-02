import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/context/AuthContext';
import { GreenfieldPlaceholder } from './GreenfieldPlaceholder';

export default function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/login" element={<GreenfieldPlaceholder title="Đăng nhập" role="Auth" />} />
          <Route path="/register" element={<GreenfieldPlaceholder title="Đăng ký" role="Auth" />} />
          <Route path="/forgot-password" element={<GreenfieldPlaceholder title="Quên mật khẩu" role="Auth" />} />
          <Route path="/reset-password" element={<GreenfieldPlaceholder title="Đặt lại mật khẩu" role="Auth" />} />

          <Route path="/dashboard" element={<GreenfieldPlaceholder title="Student Dashboard" role="Student" />} />
          <Route path="/management/admin/*" element={<GreenfieldPlaceholder title="Admin Workspace" role="Admin" />} />
          <Route path="/management/content-manager/*" element={<GreenfieldPlaceholder title="Content Manager Workspace" role="Content Manager" />} />
          <Route path="/management/teacher/*" element={<GreenfieldPlaceholder title="Teacher Workspace" role="Teacher" />} />

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<GreenfieldPlaceholder title="Greenfield Route" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
