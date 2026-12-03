import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import DashboardPage from '@/pages/DashboardPage';
import CasesPage from '@/pages/CasesPage';
import CaseDetailPage from '@/pages/CaseDetailPage';
import MissionsPage from '@/pages/MissionsPage';
import AdjudicationPage from '@/pages/AdjudicationPage';
import SimulationPage from '@/pages/SimulationPage';
import ExportPage from '@/pages/ExportPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Simulation page - full screen, no layout */}
        <Route path="/simulation" element={<SimulationPage />} />

        {/* Main app with layout */}
        <Route path="/" element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="cases" element={<CasesPage />} />
          <Route path="cases/:id" element={<CaseDetailPage />} />
          <Route path="missions" element={<MissionsPage />} />
          <Route path="adjudication" element={<AdjudicationPage />} />
          <Route path="simulation" element={<SimulationPage />} />
          <Route path="export" element={<ExportPage />} />
          <Route path="*" element={<div className="p-6"><h1 className="text-2xl font-bold">404 - Not Found</h1></div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
