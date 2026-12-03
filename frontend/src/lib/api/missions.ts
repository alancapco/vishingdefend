import { apiClient } from './client';

export const missionsApi = {
  // List all missions with optional filters
  async getMissions(params?: { state?: string; caseId?: string; limit?: number }) {
    const queryParams = new URLSearchParams();
    if (params?.state) queryParams.append('state', params.state);
    if (params?.caseId) queryParams.append('caseId', params.caseId);
    if (params?.limit) queryParams.append('limit', params.limit.toString());

    const query = queryParams.toString();
    return apiClient.get(`/missions${query ? `?${query}` : ''}`);
  },

  // Get a single mission by ID
  async getMission(id: string) {
    return apiClient.get(`/missions/${id}`);
  },

  // Create a new mission
  async createMission(data: {
    caseId: string;
    personaId: string;
    targetId: string;
    extractionGoal: string;
    maxTurns?: number;
  }) {
    return apiClient.post('/missions', data);
  },

  // Start a mission
  async startMission(id: string) {
    return apiClient.post(`/missions/${id}/start`, {});
  },

  // Halt a mission
  async haltMission(id: string, reason?: string) {
    return apiClient.post(`/missions/${id}/halt`, { reason });
  },
};
