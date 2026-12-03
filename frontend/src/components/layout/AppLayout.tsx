import { Outlet, Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderOpen,
  Target,
  CheckSquare,
  Upload,
  Settings,
  AlertTriangle,
  Gamepad2,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Intelligence overview' },
  { href: '/cases', label: 'Cases', icon: FolderOpen, description: 'Impersonation cases' },
  { href: '/missions', label: 'Missions', icon: Target, description: 'Engagement missions' },
  { href: '/adjudication', label: 'Adjudication', icon: CheckSquare, description: 'Review artefacts' },
  { href: '/simulation', label: 'Simulation', icon: Gamepad2, description: 'Interactive demo' },
  { href: '/export', label: 'Export', icon: Upload, description: 'STIX/TAXII export' },
];

export function AppLayout() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-capco-gray-50">
      {/* Demo Warning Banner */}
      <div className="bg-warning text-white px-4 py-2 text-center text-sm font-medium">
        <AlertTriangle className="inline-block w-4 h-4 mr-2" />
        DEMO ENVIRONMENT - FIXTURE DATA ONLY - NOT FOR PRODUCTION USE
      </div>

      {/* Top Bar */}
      <header className="bg-capco-black text-capco-white h-14 flex items-center px-6 border-b border-capco-gray-800">
        <div className="flex items-center gap-3">
          <Settings className="w-6 h-6" />
          <h1 className="text-lg font-semibold">ThreatDefend</h1>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <div className="text-sm text-capco-gray-400">
            Bank Impersonation Intelligence Demo
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar Navigation */}
        <aside className="w-64 bg-white border-r border-capco-gray-200 min-h-[calc(100vh-3.5rem-2.5rem)]">
          <nav className="p-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;

              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`group block px-3 py-2 rounded border-l-2 transition-colors ${
                    isActive
                      ? 'border-capco-black bg-capco-gray-100 text-capco-black'
                      : 'border-transparent text-capco-gray-600 hover:bg-capco-gray-50 hover:text-capco-black'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-5 h-5" />
                    <div className="flex-1">
                      <div className={`text-sm leading-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
                        {item.label}
                      </div>
                      <div className="text-xs text-capco-gray-400 mt-0.5">
                        {item.description}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
