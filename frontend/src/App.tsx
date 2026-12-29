import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { AppLayout } from './components/layout/AppLayout';
import { PageSkeleton } from './components/ui/skeleton';
import Login from './pages/Login';
import Register from './pages/Register';
import Onboarding from './pages/Onboarding';
import Overview from './pages/Overview';
import DataWorkspace from './pages/DataWorkspace';
import DatasetPreview from './pages/DatasetPreview';
import Sales from './pages/Sales';
import Products from './pages/Products';
import Customers from './pages/Customers';
import Financial from './pages/Financial';
import Predictive from './pages/Predictive';
import Assistant from './pages/Assistant';
import AgentOps from './pages/AgentOps';
import Recommendations from './pages/Recommendations';
import Alerts from './pages/Alerts';
import Reports from './pages/Reports';
import Team from './pages/Team';
import Settings from './pages/Settings';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="max-w-4xl mx-auto px-4 py-10"><PageSkeleton /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="max-w-4xl mx-auto px-4 py-10"><PageSkeleton /></div>;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Overview />} />
        <Route path="/data" element={<DataWorkspace />} />
        <Route path="/data/preview" element={<DatasetPreview />} />
        <Route path="/sales" element={<Sales />} />
        <Route path="/products" element={<Products />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/financial" element={<Financial />} />
        <Route path="/predictive" element={<Predictive />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/agents" element={<AgentOps />} />
        <Route path="/recommendations" element={<Recommendations />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/team" element={<Team />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
