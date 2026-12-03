import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { CheckCircle, XCircle, Edit3, AlertCircle, TrendingUp, Shield } from 'lucide-react';

interface Artefact {
  id: string;
  type: string;
  value: string;
  confidence: number;
  verificationState: string;
  sourceSpan: {
    messageId: string;
    turnNumber: number;
    startOffset: number;
    endOffset: number;
    rawText: string;
    context: string;
  };
  case: {
    caseNumber: string;
    targetBank: string;
  };
  mission: {
    missionNumber: string;
  } | null;
  extractedAt: string;
}

interface TypeSafeAssistance {
  recommendation: {
    decision: 'ACCEPT' | 'EDIT' | 'REJECT';
    confidence: number;
    distribution: Record<string, number>;
    reasoning: string;
  };
  fraudAssessment: {
    isFraud: boolean;
    probability: number;
  };
  qualityScores: {
    formatValidity: number;
    contextConsistency: number;
    extractionAccuracy: number;
    overall: number;
  };
}

export default function AdjudicationPage() {
  const [selectedArtefact, setSelectedArtefact] = useState<string | null>(null);
  const [decision, setDecision] = useState<'ACCEPT' | 'EDIT' | 'REJECT' | null>(null);
  const [reason, setReason] = useState('');
  const [editedValue, setEditedValue] = useState('');
  const queryClient = useQueryClient();

  const { data: artefacts, isLoading } = useQuery<Artefact[]>({
    queryKey: ['artefacts', 'pending'],
    queryFn: () => apiClient.get('/artefacts?state=EXTRACTED&limit=100'),
  });

  const { data: assistance, isLoading: assistanceLoading } = useQuery<TypeSafeAssistance>({
    queryKey: ['assistance', selectedArtefact],
    queryFn: () => apiClient.get(`/artefacts/${selectedArtefact}/assistance`),
    enabled: !!selectedArtefact,
  });

  const adjudicateMutation = useMutation({
    mutationFn: (data: { id: string; decision: string; reason: string; editedValue?: string }) =>
      apiClient.post(`/artefacts/${data.id}/adjudicate`, {
        decision: data.decision,
        reason: data.reason,
        editedValue: data.editedValue,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['artefacts'] });
      setSelectedArtefact(null);
      setDecision(null);
      setReason('');
      setEditedValue('');
    },
  });

  const selectedArtefactData = artefacts?.find((a) => a.id === selectedArtefact);

  useEffect(() => {
    if (selectedArtefactData) {
      setEditedValue(selectedArtefactData.value);
    }
  }, [selectedArtefactData]);

  const handleSubmit = () => {
    if (!selectedArtefact || !decision || !reason) return;

    adjudicateMutation.mutate({
      id: selectedArtefact,
      decision,
      reason,
      editedValue: decision === 'EDIT' ? editedValue : undefined,
    });
  };

  const getDecisionColor = (d: string) => {
    switch (d) {
      case 'ACCEPT': return 'bg-success/10 text-success border-success/30';
      case 'EDIT': return 'bg-warning/10 text-warning border-warning/30';
      case 'REJECT': return 'bg-error/10 text-error border-error/30';
      default: return 'bg-capco-gray-100 text-capco-gray-600 border-capco-gray-300';
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-capco-black mb-2">
          Artefact Adjudication
        </h1>
        <p className="text-sm text-capco-gray-500">
          Human review of extracted intelligence with TypeSafe AI assistance
        </p>
      </div>

      {/* Fixture Warning */}
      <div className="mb-6 p-4 bg-warning/10 border border-warning/30 rounded flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-capco-gray-900">
            Fixture Data - TypeSafe AI Demonstration
          </p>
          <p className="text-xs text-capco-gray-600 mt-1">
            All artefacts are from synthetic conversations. TypeSafe AI provides semantic decision assistance.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Left: Artefact Queue */}
        <div className="col-span-1 bg-white rounded-lg border border-capco-gray-200">
          <div className="p-4 border-b border-capco-gray-200">
            <h2 className="font-semibold">Pending Review ({artefacts?.length || 0})</h2>
          </div>
          <div className="divide-y divide-capco-gray-200 max-h-[calc(100vh-300px)] overflow-y-auto">
            {isLoading ? (
              <div className="p-8 text-center text-capco-gray-500">Loading...</div>
            ) : !artefacts || artefacts.length === 0 ? (
              <div className="p-8 text-center text-capco-gray-500">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-capco-gray-300" />
                <p>All artefacts reviewed</p>
              </div>
            ) : (
              artefacts.map((art) => (
                <button
                  key={art.id}
                  onClick={() => setSelectedArtefact(art.id)}
                  className={`w-full p-3 text-left hover:bg-capco-gray-50 transition-colors ${
                    selectedArtefact === art.id ? 'bg-capco-gray-100' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-capco-gray-500 uppercase">
                      {art.type}
                    </span>
                    <span className="text-xs text-capco-gray-400">
                      {(art.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-sm font-mono truncate text-capco-black">{art.value}</p>
                  <p className="text-xs text-capco-gray-400 mt-1">{art.case.targetBank}</p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Artefact Detail & Adjudication */}
        <div className="col-span-2 space-y-6">
          {!selectedArtefactData ? (
            <div className="bg-white rounded-lg border border-capco-gray-200 p-12 text-center">
              <Shield className="w-16 h-16 mx-auto mb-4 text-capco-gray-300" />
              <p className="text-capco-gray-500">Select an artefact to review</p>
            </div>
          ) : (
            <>
              {/* Artefact Details */}
              <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
                <h3 className="font-semibold mb-4">Artefact Details</h3>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs text-capco-gray-500 uppercase">Type</label>
                    <p className="font-medium">{selectedArtefactData.type}</p>
                  </div>
                  <div>
                    <label className="text-xs text-capco-gray-500 uppercase">Confidence</label>
                    <p className="font-medium">{(selectedArtefactData.confidence * 100).toFixed(1)}%</p>
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs text-capco-gray-500 uppercase">Extracted Value</label>
                    <p className="font-mono text-sm bg-capco-gray-50 p-2 rounded mt-1">
                      {selectedArtefactData.value}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-capco-gray-500 uppercase mb-2 block">
                    Source Context (Turn {selectedArtefactData.sourceSpan.turnNumber})
                  </label>
                  <div className="bg-capco-gray-50 p-3 rounded text-sm">
                    <p className="text-capco-gray-700">
                      {selectedArtefactData.sourceSpan.context.substring(
                        0,
                        selectedArtefactData.sourceSpan.context.indexOf(selectedArtefactData.sourceSpan.rawText)
                      )}
                      <span className="bg-yellow-200 font-semibold">
                        {selectedArtefactData.sourceSpan.rawText}
                      </span>
                      {selectedArtefactData.sourceSpan.context.substring(
                        selectedArtefactData.sourceSpan.context.indexOf(selectedArtefactData.sourceSpan.rawText) +
                        selectedArtefactData.sourceSpan.rawText.length
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* TypeSafe AI Assistance */}
              {assistanceLoading ? (
                <div className="bg-white rounded-lg border border-capco-gray-200 p-6 text-center">
                  <TrendingUp className="w-8 h-8 mx-auto mb-2 text-capco-gray-400 animate-pulse" />
                  <p className="text-sm text-capco-gray-500">TypeSafe AI analyzing...</p>
                </div>
              ) : assistance ? (
                <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg border border-info/20 p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <TrendingUp className="w-5 h-5 text-info" />
                    <h3 className="font-semibold">TypeSafe AI Assistance</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-white rounded p-3">
                      <label className="text-xs text-capco-gray-500 uppercase block mb-1">
                        Recommended Decision
                      </label>
                      <p className="font-semibold text-lg">{assistance.recommendation.decision}</p>
                      <p className="text-xs text-capco-gray-500 mt-1">
                        {(assistance.recommendation.confidence * 100).toFixed(0)}% confidence
                      </p>
                    </div>
                    <div className="bg-white rounded p-3">
                      <label className="text-xs text-capco-gray-500 uppercase block mb-1">
                        Fraud Probability
                      </label>
                      <p className="font-semibold text-lg">
                        {(assistance.fraudAssessment.probability * 100).toFixed(0)}%
                      </p>
                      <p className="text-xs text-capco-gray-500 mt-1">
                        {assistance.fraudAssessment.isFraud ? 'Likely fraud' : 'Review needed'}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded p-3 mb-4">
                    <label className="text-xs text-capco-gray-500 uppercase block mb-2">
                      Quality Scores
                    </label>
                    <div className="space-y-2">
                      {[
                        { label: 'Format Validity', value: assistance.qualityScores.formatValidity },
                        { label: 'Context Consistency', value: assistance.qualityScores.contextConsistency },
                        { label: 'Extraction Accuracy', value: assistance.qualityScores.extractionAccuracy },
                      ].map((score) => (
                        <div key={score.label}>
                          <div className="flex justify-between text-xs mb-1">
                            <span>{score.label}</span>
                            <span className="font-medium">{score.value.toFixed(0)}/100</span>
                          </div>
                          <div className="h-2 bg-capco-gray-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-info transition-all"
                              style={{ width: `${score.value}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-sm text-capco-gray-700 italic">
                    {assistance.recommendation.reasoning}
                  </p>
                </div>
              ) : null}

              {/* Adjudication Form */}
              <div className="bg-white rounded-lg border border-capco-gray-200 p-6">
                <h3 className="font-semibold mb-4">Your Decision</h3>

                <div className="flex gap-3 mb-4">
                  {(['ACCEPT', 'EDIT', 'REJECT'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => setDecision(d)}
                      className={`flex-1 p-3 rounded border-2 transition-all ${
                        decision === d ? getDecisionColor(d) : 'border-capco-gray-300 hover:bg-capco-gray-50'
                      }`}
                    >
                      {d === 'ACCEPT' && <CheckCircle className="w-5 h-5 mx-auto mb-1" />}
                      {d === 'EDIT' && <Edit3 className="w-5 h-5 mx-auto mb-1" />}
                      {d === 'REJECT' && <XCircle className="w-5 h-5 mx-auto mb-1" />}
                      <p className="text-sm font-medium">{d}</p>
                    </button>
                  ))}
                </div>

                {decision === 'EDIT' && (
                  <div className="mb-4">
                    <label className="block text-sm font-medium mb-1">Corrected Value</label>
                    <input
                      type="text"
                      value={editedValue}
                      onChange={(e) => setEditedValue(e.target.value)}
                      className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                    />
                  </div>
                )}

                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">
                    Reason <span className="text-error">*</span>
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    placeholder="Explain your decision..."
                    className="w-full px-3 py-2 border border-capco-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-capco-black"
                  />
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={!decision || !reason || adjudicateMutation.isPending}
                  className="w-full px-4 py-2 bg-capco-black text-white rounded hover:bg-capco-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {adjudicateMutation.isPending ? 'Submitting...' : 'Submit Decision'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
