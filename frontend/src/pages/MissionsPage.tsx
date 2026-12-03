import { useQuery } from '@tanstack/react-query';
import { missionsApi } from '@/lib/api/missions';
import { Clock, Target, CheckCircle, AlertCircle, PlayCircle, XCircle } from 'lucide-react';

const STATE_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  IDLE: { label: 'Idle', color: 'bg-gray-100 text-gray-700', icon: Clock },
  ASSIGNED: { label: 'Assigned', color: 'bg-blue-100 text-blue-700', icon: Target },
  ENGAGING: { label: 'Engaging', color: 'bg-purple-100 text-purple-700', icon: PlayCircle },
  EXTRACTING: { label: 'Extracting', color: 'bg-yellow-100 text-yellow-700', icon: AlertCircle },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700', icon: CheckCircle },
  HALTED: { label: 'Halted', color: 'bg-red-100 text-red-700', icon: XCircle },
};

export default function MissionsPage() {
  const { data: missions, isLoading, error } = useQuery({
    queryKey: ['missions'],
    queryFn: () => missionsApi.getMissions(),
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="w-5 h-5" />
            <span className="font-semibold">Error loading missions</span>
          </div>
          <p className="text-red-600 text-sm mt-2">{(error as Error).message}</p>
        </div>
      </div>
    );
  }

  const missionsArray = Array.isArray(missions) ? missions : [];

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-capco-black mb-2">Engagement Missions</h1>
        <p className="text-capco-gray-600">
          Active and completed social engineering missions for intelligence gathering
        </p>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {Object.entries(
          missionsArray.reduce((acc: Record<string, number>, mission: any) => {
            acc[mission.state] = (acc[mission.state] || 0) + 1;
            return acc;
          }, {})
        ).map(([state, count]) => {
          const config = STATE_CONFIG[state] || STATE_CONFIG.IDLE;
          const Icon = config.icon;
          return (
            <div key={state} className="bg-white rounded-lg border border-capco-gray-200 p-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${config.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-capco-black">{count}</div>
                  <div className="text-sm text-capco-gray-600">{config.label}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Missions List */}
      {missionsArray.length === 0 ? (
        <div className="bg-white rounded-lg border border-capco-gray-200 p-12 text-center">
          <Target className="w-16 h-16 text-capco-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-capco-gray-600 mb-2">No missions yet</h3>
          <p className="text-capco-gray-500">Missions will appear here once created</p>
        </div>
      ) : (
        <div className="space-y-4">
          {missionsArray.map((mission: any) => {
            const config = STATE_CONFIG[mission.state] || STATE_CONFIG.IDLE;
            const Icon = config.icon;

            return (
              <div
                key={mission.id}
                className="bg-white rounded-lg border border-capco-gray-200 p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-xl font-bold text-capco-black">
                        {mission.missionNumber}
                      </h3>
                      <span className={`px-3 py-1 rounded-full text-sm font-semibold ${config.color}`}>
                        <Icon className="w-4 h-4 inline-block mr-1" />
                        {config.label}
                      </span>
                    </div>
                    <div className="text-sm text-capco-gray-600 space-y-1">
                      <div>
                        <span className="font-semibold">Extraction Goal:</span>{' '}
                        <span className="font-mono bg-capco-gray-100 px-2 py-0.5 rounded">
                          {mission.extractionGoal}
                        </span>
                      </div>
                      {mission.startedAt && (
                        <div>
                          <span className="font-semibold">Started:</span>{' '}
                          {new Date(mission.startedAt).toLocaleString()}
                        </div>
                      )}
                      {mission.completedAt && (
                        <div>
                          <span className="font-semibold">Completed:</span>{' '}
                          {new Date(mission.completedAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Transcript Preview */}
                {mission.transcript && mission.transcript.length > 0 && (
                  <div className="mt-4 border-t border-capco-gray-200 pt-4">
                    <h4 className="text-sm font-semibold text-capco-gray-700 mb-3">
                      Conversation Transcript ({mission.transcript.length} turns)
                    </h4>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {mission.transcript.map((turn: any, idx: number) => (
                        <div
                          key={idx}
                          className={`text-sm p-3 rounded-lg ${
                            turn.role === 'scammer'
                              ? 'bg-red-50 border border-red-200'
                              : 'bg-blue-50 border border-blue-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-xs uppercase">
                              {turn.role === 'scammer' ? '🎭 Scammer' : '👤 Persona'}
                            </span>
                            <span className="text-xs text-capco-gray-500">Turn {turn.turn}</span>
                          </div>
                          <p className="text-capco-gray-700">{turn.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* State History */}
                {mission.stateHistory && mission.stateHistory.length > 0 && (
                  <div className="mt-4 border-t border-capco-gray-200 pt-4">
                    <h4 className="text-sm font-semibold text-capco-gray-700 mb-3">State History</h4>
                    <div className="flex gap-2 flex-wrap">
                      {mission.stateHistory.map((history: any, idx: number) => (
                        <div
                          key={idx}
                          className="text-xs bg-capco-gray-100 px-3 py-1 rounded-full"
                          title={history.note}
                        >
                          <span className="font-semibold">{history.state}</span>
                          {history.note && (
                            <span className="text-capco-gray-600 ml-1">— {history.note}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
