import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/Login';
import { MyPgsPage } from './pages/owner/MyPgs';
import { PgDetailPage } from './pages/owner/PgDetail';
import { RequestsPage } from './pages/owner/Requests';
import { NewPgPage } from './pages/owner/NewPg';
import { OwnersPage } from './pages/admin/Owners';
import { OwnerDetailPage } from './pages/admin/OwnerDetail';
import { ApprovalsPage } from './pages/admin/Approvals';
import { useSession } from './session';

export function App() {
  const { session } = useSession();

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (session.kind === 'admin') {
    return (
      <AppShell>
        <Routes>
          <Route path="/admin/owners" element={<OwnersPage />} />
          <Route path="/admin/owners/:ownerId" element={<OwnerDetailPage />} />
          <Route path="/admin/approvals" element={<ApprovalsPage />} />
          <Route path="*" element={<Navigate to="/admin/owners" replace />} />
        </Routes>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<MyPgsPage />} />
        <Route path="/pgs/new" element={<NewPgPage />} />
        <Route path="/pgs/:pgId" element={<PgDetailPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
