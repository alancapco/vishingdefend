import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import type { Case, CreateCaseRequest } from '@/types/case.types';
import { AlertTriangle, FolderOpen, Plus } from 'lucide-react';

export default function CasesPage() {
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();

  const { data: cases, isLoading } = useQuery<Case[]>({
    queryKey: ['cases'],
    queryFn: () => apiClient.get('/cases?limit=50'),
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateCaseRequest) => apiClient.post('/cases', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      setShowForm(false);
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    const data: CreateCaseRequest = {
      sourceType: formData.get('sourceType') as any,
      sourceChannel: formData.get('sourceChannel') as string,
      submitterRole: formData.get('submitterRole') as string,
      originalArtifact: formData.get('originalArtifact') as string,
      detectedAt: new Date().toISOString(),
      brandType: formData.get('brandType') as any,
      targetBank: formData.get('targetBank') as string,
    };

    createMutation.mutate(data);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-capco-black mb-2">
            Impersonation Cases
          </h1>
          <p className="text-sm text-capco-gray-500">
            Manage bank brand impersonation cases with full provenance tracking
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2 bg-capco-black text-white rounded hover:bg-capco-gray-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Case
        </button>
      </div>

      {/* Fixture Data Warning */}
      <div className="mb-6 p-4 bg-warning/10 border border-warning/30 rounded flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-capco-gray-900">
            Fixture Data Only - Demo Environment
          </p>
          <p className="text-xs text-capco-gray-600 mt-1">
            All cases displayed are synthetic fixtures for demonstration purposes.
            No real scammers or personal data are involved.
          </p>
        </div>
      </div>

      {/* Create Form */}
      {showForm && (
        <div className="mb-6 bg-white p-6 rounded-lg border border-capco-gray-200">
          <h2 className="text-lg font-semibold mb-4">Create New Case</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                  Source Type
                </label>
                <select
                  name="sourceType"
                  required
                  className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                >
                  <option value="URL">URL</option>
                  <option value="SMS">SMS</option>
                  <option value="SCREENSHOT">Screenshot</option>
                  <option value="CUSTOMER_SERVICE_HANDLE">Customer Service Handle</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                  Brand Type
                </label>
                <select
                  name="brandType"
                  required
                  className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                >
                  <option value="WEBSITE">Website</option>
                  <option value="SMS">SMS</option>
                  <option value="APP">Mobile App</option>
                  <option value="CUSTOMER_SERVICE">Customer Service</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                  Target Bank
                </label>
                <input
                  type="text"
                  name="targetBank"
                  required
                  placeholder="e.g., HSBC, Standard Chartered"
                  className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                  Source Channel
                </label>
                <input
                  type="text"
                  name="sourceChannel"
                  required
                  placeholder="e.g., customer-report, monitoring"
                  className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                  Submitter Role
                </label>
                <input
                  type="text"
                  name="submitterRole"
                  required
                  defaultValue="analyst"
                  className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-capco-gray-700 mb-1">
                Original Artifact
              </label>
              <textarea
                name="originalArtifact"
                required
                rows={3}
                placeholder="Paste the suspicious URL, SMS text, or other artifact..."
                className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
              />
            </div>

            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 border border-capco-gray-300 rounded hover:bg-capco-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="px-4 py-2 bg-capco-black text-white rounded hover:bg-capco-gray-800 transition-colors disabled:opacity-50"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Case'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cases List */}
      <div className="bg-white rounded-lg border border-capco-gray-200">
        <div className="p-4 border-b border-capco-gray-200">
          <h2 className="text-lg font-semibold">Recent Cases</h2>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-capco-gray-500">
            Loading cases...
          </div>
        ) : !cases || cases.length === 0 ? (
          <div className="p-8 text-center">
            <FolderOpen className="w-12 h-12 text-capco-gray-300 mx-auto mb-3" />
            <p className="text-capco-gray-500">No cases found</p>
            <p className="text-sm text-capco-gray-400 mt-1">
              Create your first case to get started
            </p>
          </div>
        ) : (
          <div className="divide-y divide-capco-gray-200">
            {cases.map((c) => (
              <div key={c.id} className="p-4 hover:bg-capco-gray-50 transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="font-mono text-sm font-semibold text-capco-black">
                        {c.caseNumber}
                      </span>
                      <span className={`px-2 py-0.5 text-xs rounded-full ${
                        c.status === 'OPEN' ? 'bg-info/10 text-info' :
                        c.status === 'IN_PROGRESS' ? 'bg-warning/10 text-warning' :
                        c.status === 'COMPLETED' ? 'bg-success/10 text-success' :
                        'bg-capco-gray-100 text-capco-gray-600'
                      }`}>
                        {c.status.replace('_', ' ')}
                      </span>
                      <span className="text-xs text-capco-gray-500">
                        {c.targetBank}
                      </span>
                    </div>
                    <p className="text-sm text-capco-gray-700 mb-1">
                      <span className="font-medium">{c.brandType}</span> · {c.sourceType}
                    </p>
                    <p className="text-xs text-capco-gray-500 font-mono truncate">
                      {c.originalArtifact}
                    </p>
                  </div>
                  <div className="text-right text-xs text-capco-gray-500">
                    <div>{new Date(c.createdAt).toLocaleDateString()}</div>
                    <div className="mt-1">by {c.createdBy.username}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
