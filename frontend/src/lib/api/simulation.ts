import { apiClient } from './client';

export const simulationApi = {
  // Get available victim personas
  async getPersonas() {
    return apiClient.get('/simulation/personas');
  },

  // Start a new simulation session
  async startSession(data: { personaId: string; scenarioType: string }) {
    return apiClient.post('/simulation/start', data);
  },

  // Send scammer message and get victim response
  async respond(data: { sessionId: string; message: string }) {
    return apiClient.post('/simulation/respond', data);
  },

  // Get extractions for a session
  async getExtractions(sessionId: string) {
    return apiClient.get(`/simulation/${sessionId}/extractions`);
  },

  // Get debrief data
  async getDebrief(sessionId: string) {
    return apiClient.get(`/simulation/${sessionId}/debrief`);
  },

  // Complete a simulation session and create case if artefacts exist
  async completeSession(sessionId: string) {
    return apiClient.post(`/simulation/${sessionId}/complete`, {});
  },

  // Convert speech to text
  async speechToText(audioBlob: Blob): Promise<{ text: string }> {
    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.webm');

    const response = await fetch(`${apiClient['baseUrl']}/simulation/voice/stt`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || 'Speech to text failed');
    }

    return data.data;
  },

  // Send voice message and get voice response
  async respondWithVoice(sessionId: string, audioBlob: Blob): Promise<any> {
    const formData = new FormData();
    formData.append('file', audioBlob, 'audio.webm');

    const response = await fetch(`${apiClient['baseUrl']}/simulation/${sessionId}/voice/respond`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || 'Voice response failed');
    }

    return data.data;
  },

  // Get available voices
  async getVoices() {
    return apiClient.get('/simulation/voices');
  },

  // Get WebSocket URL for real-time voice streaming
  getStreamUrl(sessionId: string): string {
    const baseUrl = apiClient['baseUrl'];
    // Convert http(s) to ws(s)
    const wsProtocol = baseUrl.startsWith('https') ? 'wss' : 'ws';
    const wsBaseUrl = baseUrl.replace(/^https?/, wsProtocol);
    return `${wsBaseUrl}/simulation/${sessionId}/stream`;
  },
};

