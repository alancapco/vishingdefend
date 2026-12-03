import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import {
  PieChart,
  Pie,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { AlertTriangle, TrendingUp, Shield, Clock, FileText } from 'lucide-react';

const COLORS = ['#0A0A0A', '#3A3A3A', '#666666', '#999999', '#CCCCCC'];

export default function DashboardPage() {
  const { data: metrics, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiClient.get('/dashboard'),
    refetchInterval: 30000, // Refresh every 30s
  });

  if (isLoading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="text-center py-12">
          <div className="animate-spin w-12 h-12 border-4 border-capco-black border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-capco-gray-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-capco-black mb-2">
          Intelligence Dashboard
        </h1>
        <p className="text-sm text-capco-gray-500">
          Apate Insights-style overview of bank impersonation intelligence
        </p>
      </div>

      {/* Fixture Warning */}
      <div className="mb-6 p-4 bg-warning/10 border border-warning/30 rounded flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-sm font-medium text-capco-gray-900">
            FIXTURE DATA ONLY - DEMO PURPOSES
          </p>
          <p className="text-xs text-capco-gray-600 mt-1">
            All metrics displayed are from synthetic fixtures for demonstration. No real scammers or data involved.
          </p>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border border-capco-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <FileText className="w-5 h-5 text-capco-gray-400" />
            <span className="text-xs text-capco-gray-500 uppercase">Cases</span>
          </div>
          <p className="text-2xl font-bold text-capco-black">{metrics?.overview.totalCases || 0}</p>
          <p className="text-xs text-capco-gray-500 mt-1">{metrics?.overview.openCases || 0} open</p>
        </div>

        <div className="bg-white p-4 rounded-lg border border-capco-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <TrendingUp className="w-5 h-5 text-capco-gray-400" />
            <span className="text-xs text-capco-gray-500 uppercase">Missions</span>
          </div>
          <p className="text-2xl font-bold text-capco-black">{metrics?.overview.totalMissions || 0}</p>
          <p className="text-xs text-capco-gray-500 mt-1">{metrics?.overview.activeMissions || 0} active</p>
        </div>

        <div className="bg-white p-4 rounded-lg border border-capco-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <Shield className="w-5 h-5 text-capco-gray-400" />
            <span className="text-xs text-capco-gray-500 uppercase">Artefacts</span>
          </div>
          <p className="text-2xl font-bold text-capco-black">{metrics?.overview.totalArtefacts || 0}</p>
          <p className="text-xs text-capco-gray-500 mt-1">{metrics?.overview.verifiedArtefacts || 0} verified</p>
        </div>

        <div className="bg-white p-4 rounded-lg border border-capco-gray-200">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="w-5 h-5 text-capco-gray-400" />
            <span className="text-xs text-capco-gray-500 uppercase">Pending Review</span>
          </div>
          <p className="text-2xl font-bold text-capco-black">{metrics?.overview.pendingAdjudication || 0}</p>
          <p className="text-xs text-capco-gray-500 mt-1">awaiting adjudication</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        {/* Scam Types */}
        <div className="bg-white p-6 rounded-lg border border-capco-gray-200">
          <h3 className="font-semibold mb-4">Scam Type Distribution</h3>
          <div className="text-xs text-capco-gray-500 mb-4 italic">Fixture data - demonstration only</div>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={metrics?.scamTypes || []}
                dataKey="count"
                nameKey="type"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label={(entry) => `${entry.type}: ${entry.percentage}%`}
              >
                {(metrics?.scamTypes || []).map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Impersonated Banks */}
        <div className="bg-white p-6 rounded-lg border border-capco-gray-200">
          <h3 className="font-semibold mb-4">Impersonated Organizations</h3>
          <div className="text-xs text-capco-gray-500 mb-4 italic">Fixture data - demonstration only</div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={metrics?.casesByBank || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
              <XAxis dataKey="bank" tick={{ fontSize: 11 }} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="count" fill="#0A0A0A" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Artefact Types */}
        <div className="bg-white p-6 rounded-lg border border-capco-gray-200">
          <h3 className="font-semibold mb-4">Extracted Artefact Types</h3>
          <div className="text-xs text-capco-gray-500 mb-4 italic">Fixture data - demonstration only</div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={metrics?.artefactsByType || []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
              <XAxis type="number" />
              <YAxis dataKey="type" type="category" tick={{ fontSize: 11 }} width={80} />
              <Tooltip />
              <Bar dataKey="count" fill="#3A3A3A" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Throughput Panel */}
        <div className="bg-white p-6 rounded-lg border border-capco-gray-200">
          <h3 className="font-semibold mb-2">Total Minutes Engaged for Month</h3>
          <div className="text-xs text-warning font-medium mb-4 uppercase">
            ⚠️ THROUGHPUT ONLY - NOT VALUE OR LOSS PREVENTED
          </div>
          <div className="text-center py-8">
            <p className="text-5xl font-bold text-capco-black mb-2">
              {metrics?.throughput.totalMinutesEngaged || 0}
            </p>
            <p className="text-sm text-capco-gray-500">minutes</p>
            <div className="mt-6 pt-6 border-t border-capco-gray-200">
              <p className="text-xs text-capco-gray-500 uppercase mb-1">Average per Mission</p>
              <p className="text-2xl font-semibold">
                {metrics?.throughput.averageMinutesPerMission || 0} min
              </p>
            </div>
          </div>
          <div className="text-xs text-capco-gray-500 italic mt-4">
            Note: This is a throughput metric, not an effectiveness or value measure.
          </div>
        </div>
      </div>

      {/* Daily Activity */}
      <div className="bg-white p-6 rounded-lg border border-capco-gray-200 mb-6">
        <h3 className="font-semibold mb-4">Daily Artefact Extraction Activity (Last 30 Days)</h3>
        <div className="text-xs text-capco-gray-500 mb-4 italic">Fixture data - demonstration only</div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={metrics?.dailyActivity || []}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey="count" stroke="#0A0A0A" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Tactic Taxonomy */}
      <div className="bg-white p-6 rounded-lg border border-capco-gray-200">
        <h3 className="font-semibold mb-4">Observed Scammer Tactics</h3>
        <div className="text-xs text-capco-gray-500 mb-4 italic">Fixture data - demonstration only</div>
        <div className="space-y-3">
          {(metrics?.tactics || []).map((tactic: any, index: number) => (
            <div key={index} className="flex items-center gap-4">
              <div className="flex-1">
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium">{tactic.tactic}</span>
                  <span className="text-sm text-capco-gray-500">{tactic.count}</span>
                </div>
                <div className="h-2 bg-capco-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-capco-black"
                    style={{ width: `${(tactic.count / 20) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
