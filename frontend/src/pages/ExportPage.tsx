import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { Upload, Download, Share2, CheckCircle, Clock, AlertCircle, FileJson } from 'lucide-react';

export default function ExportPage() {
  const [selectedCases, setSelectedCases] = useState<string[]>([]);
  const queryClient = useQueryClient();

  // Fetch cases available for export
  const { data: cases, isLoading: casesLoading } = useQuery({
    queryKey: ['cases-for-export'],
    queryFn: () => apiClient.get('/cases?status=RESOLVED&limit=50'),
  });

  // Fetch existing exports
  const { data: exports, isLoading: exportsLoading } = useQuery({
    queryKey: ['exports'],
    queryFn: () => apiClient.get('/export'),
  });

  // Create STIX export mutation
  const createExportMutation = useMutation({
    mutationFn: (data: { caseIds: string[]; format: string }) =>
      apiClient.post('/export/stix', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exports'] });
      setSelectedCases([]);
    },
  });

  // Publish to TAXII mutation
  const publishMutation = useMutation({
    mutationFn: (exportId: string) => apiClient.post(`/export/${exportId}/publish`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exports'] });
    },
  });

  const handleSelectCase = (caseId: string) => {
    setSelectedCases(prev =>
      prev.includes(caseId) ? prev.filter(id => id !== caseId) : [...prev, caseId]
    );
  };

  const handleCreateExport = () => {
    if (selectedCases.length === 0) return;
    createExportMutation.mutate({
      caseIds: selectedCases,
      format: 'STIX_2_1',
    });
  };

  const handleDownload = (exportId: string, exportData: any) => {
    const blob = new Blob([JSON.stringify(exportData.stixBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `threat-intel-export-${exportId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-capco-black mb-2">STIX/TAXII Export</h1>
        <p className="text-capco-gray-600">
          Export threat intelligence in STIX 2.1 format and publish to TAXII servers
        </p>
      </div>

      {/* Info Banner */}
      <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <FileJson className="w-5 h-5 text-blue-600 mt-0.5" />
          <div>
            <h3 className="font-semibold text-blue-900 mb-1">About STIX & TAXII</h3>
            <p className="text-sm text-blue-800">
              <strong>STIX</strong> (Structured Threat Information eXpression) is a standardized format
              for cyber threat intelligence. <strong>TAXII</strong> (Trusted Automated eXchange of Intelligence
              Information) enables automated sharing between organizations.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create New Export */}
        <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
          <h2 className="text-xl font-bold text-capco-black mb-4 flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Create New Export
          </h2>

          {casesLoading ? (
            <div className="animate-pulse space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-16 bg-gray-200 rounded"></div>
              ))}
            </div>
          ) : cases && cases.length > 0 ? (
            <>
              <p className="text-sm text-capco-gray-600 mb-4">
                Select resolved cases to include in STIX export bundle
              </p>
              <div className="space-y-2 mb-4 max-h-96 overflow-y-auto">
                {cases.map((caseItem: any) => (
                  <label
                    key={caseItem.id}
                    className="flex items-start gap-3 p-3 border border-capco-gray-200 rounded-lg hover:bg-capco-gray-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCases.includes(caseItem.id)}
                      onChange={() => handleSelectCase(caseItem.id)}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="font-semibold text-sm">{caseItem.caseNumber}</div>
                      <div className="text-xs text-capco-gray-600">
                        {caseItem.brandType} • {caseItem.targetBank}
                      </div>
                      <div className="text-xs text-capco-gray-500 mt-1">
                        {caseItem.artefactCount || 0} artefacts
                      </div>
                    </div>
                  </label>
                ))}
              </div>
              <button
                onClick={handleCreateExport}
                disabled={selectedCases.length === 0 || createExportMutation.isPending}
                className="w-full bg-capco-black text-white py-2 px-4 rounded-lg font-semibold hover:bg-capco-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {createExportMutation.isPending
                  ? 'Creating Export...'
                  : `Create STIX Bundle (${selectedCases.length} cases)`}
              </button>
              {createExportMutation.isSuccess && (
                <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
                  ✓ Export created successfully
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-8 text-capco-gray-500">
              <p>No resolved cases available for export</p>
              <p className="text-xs mt-2">Complete and resolve cases first</p>
            </div>
          )}
        </div>

        {/* Export History */}
        <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
          <h2 className="text-xl font-bold text-capco-black mb-4 flex items-center gap-2">
            <Download className="w-5 h-5" />
            Export History
          </h2>

          {exportsLoading ? (
            <div className="animate-pulse space-y-3">
              {[1, 2].map(i => (
                <div key={i} className="h-24 bg-gray-200 rounded"></div>
              ))}
            </div>
          ) : exports && exports.length > 0 ? (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {exports.map((exportItem: any) => (
                <div
                  key={exportItem.id}
                  className="border border-capco-gray-200 rounded-lg p-4"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-semibold text-sm">
                        {exportItem.format} Export
                      </div>
                      <div className="text-xs text-capco-gray-600">
                        {exportItem.caseCount} cases • {exportItem.indicatorCount} indicators
                      </div>
                    </div>
                    <span
                      className={`px-2 py-1 rounded text-xs font-semibold ${
                        exportItem.publishedAt
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {exportItem.publishedAt ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" /> Published
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Ready
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="text-xs text-capco-gray-500 mb-3">
                    Created: {new Date(exportItem.createdAt).toLocaleString()}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDownload(exportItem.id, exportItem)}
                      className="flex-1 bg-capco-gray-100 text-capco-black py-2 px-3 rounded text-xs font-semibold hover:bg-capco-gray-200 transition"
                    >
                      <Download className="w-3 h-3 inline mr-1" />
                      Download JSON
                    </button>
                    {!exportItem.publishedAt && (
                      <button
                        onClick={() => publishMutation.mutate(exportItem.id)}
                        disabled={publishMutation.isPending}
                        className="flex-1 bg-blue-500 text-white py-2 px-3 rounded text-xs font-semibold hover:bg-blue-600 disabled:opacity-50 transition"
                      >
                        <Share2 className="w-3 h-3 inline mr-1" />
                        {publishMutation.isPending ? 'Publishing...' : 'Publish to TAXII'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-capco-gray-500">
              <p>No exports created yet</p>
              <p className="text-xs mt-2">Create your first STIX bundle</p>
            </div>
          )}
        </div>
      </div>

      {/* Information Cards */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-capco-gray-200 p-4">
          <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
            <FileJson className="w-4 h-4 text-blue-600" />
            STIX Format
          </h3>
          <p className="text-xs text-capco-gray-600">
            Exports include indicators (phone numbers, accounts, URLs, crypto wallets),
            threat actors, attack patterns, and relationships in STIX 2.1 JSON format.
          </p>
        </div>

        <div className="bg-white rounded-lg border border-capco-gray-200 p-4">
          <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
            <Share2 className="w-4 h-4 text-green-600" />
            TAXII Sharing
          </h3>
          <p className="text-xs text-capco-gray-600">
            Published exports are automatically shared via TAXII 2.1 protocol to configured
            threat intelligence platforms and partner organizations.
          </p>
        </div>

        <div className="bg-white rounded-lg border border-capco-gray-200 p-4">
          <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-orange-600" />
            Privacy Notice
          </h3>
          <p className="text-xs text-capco-gray-600">
            Sensitive victim information is automatically redacted. Only threat indicators
            and tactical intelligence are included in exports.
          </p>
        </div>
      </div>
    </div>
  );
}
