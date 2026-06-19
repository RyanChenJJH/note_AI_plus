// 路由表：/ → 封面，/app → 对话档案，/news → AI资讯获取，其余重定向到封面（docs/02 §5）。
import { Navigate, Route, Routes } from 'react-router-dom';
import { Cover } from '@/pages/Cover';
import { AppShell } from '@/pages/AppShell';
import { NewsShell } from '@/pages/NewsShell';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Cover />} />
      <Route path="/app" element={<AppShell />} />
      <Route path="/news" element={<NewsShell />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
