import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { ArrowLeft, Calendar, Building2, AlertCircle } from 'lucide-react';

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: caseData, isLoading, error } = useQuery({
    queryKey: ['case', id],
    queryFn: () => apiClient.get(`/cases/${id}`),
  });

  const { data: artefacts } = useQuery({
    queryKey: ['case-artefacts', id],
    queryFn: () => apiClient.get(`/cases/${id}/artefacts`),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-64 mb-4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="w-5 h-5" />
            <span className="font-semibold">Case not found</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Back button */}
      <button
        onClick={() => navigate('/cases')}
        className="flex items-center gap-2 text-capco-gray-600 hover:text-capco-black mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Cases
      </button>

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-3xl font-bold text-capco-black">{caseData.caseNumber}</h1>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
            caseData.status === 'OPEN' ? 'bg-blue-100 text-blue-700' :
            caseData.status === 'INVESTIGATING' ? 'bg-yellow-100 text-yellow-700' :
            caseData.status === 'RESOLVED' ? 'bg-green-100 text-green-700' :
            'bg-gray-100 text-gray-700'
          }`}>
            {caseData.status}
          </span>
        </div>
        <p className="text-capco-gray-600">{caseData.brandType} impersonation case</p>
      </div>

      {/* Case Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
          <h2 className="text-lg font-bold text-capco-black mb-4">Case Information</h2>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-capco-gray-500">Source Type</dt>
              <dd className="text-sm font-medium text-capco-black">{caseData.sourceType}</dd>
            </div>
            <div>
              <dt className="text-sm text-capco-gray-500">Source Channel</dt>
              <dd className="text-sm font-medium text-capco-black">{caseData.sourceChannel}</dd>
            </div>
            <div>
              <dt className="text-sm text-capco-gray-500">Target Bank</dt>
              <dd className="text-sm font-medium text-capco-black flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                {caseData.targetBank}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-capco-gray-500">Detected At</dt>
              <dd className="text-sm font-medium text-capco-black flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                {new Date(caseData.detectedAt).toLocaleString()}
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
          <h2 className="text-lg font-bold text-capco-black mb-4">Original Artifact</h2>
          <div className="bg-capco-gray-50 rounded p-4 text-sm font-mono whitespace-pre-wrap">
            {caseData.originalArtifact}
          </div>
        </div>
      </div>

      {/* Extracted Artefacts */}
      <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
        <h2 className="text-lg font-bold text-capco-black mb-4">
          Extracted Artefacts ({artefacts?.length || 0})
        </h2>
        {artefacts && artefacts.length > 0 ? (
          <div className="space-y-3">
            {artefacts.map((artefact: any) => (
              <div key={artefact.id} className="bg-capco-gray-50 rounded-lg p-4 border border-capco-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-sm">{artefact.type}</span>
                  <span className={`px-2 py-1 rounded text-xs font-semibold ${
                    artefact.adjudicationStatus === 'APPROVED' ? 'bg-green-100 text-green-700' :
                    artefact.adjudicationStatus === 'REJECTED' ? 'bg-red-100 text-red-700' :
                    'bg-yellow-100 text-yellow-700'
                  }`}>
                    {artefact.adjudicationStatus || 'PENDING'}
                  </span>
                </div>
                <div className="font-mono text-sm bg-white p-3 rounded mb-2">
                  {artefact.value}
                </div>
                {artefact.context && (
                  <div className="text-xs text-capco-gray-600">
                    Context: {artefact.context}
                  </div>
                )}
                <div className="flex items-center justify-between mt-2 text-xs text-capco-gray-500">
                  <span>Confidence: {Math.round((artefact.confidence || 0) * 100)}%</span>
                  <span>Extracted: {new Date(artefact.extractedAt).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-capco-gray-500 text-center py-8">No artefacts extracted yet</p>
        )}
      </div>
    </div>
  );
}
