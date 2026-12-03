/**
 * Phase 2.5: Frontend WebSocket Live Voice Implementation
 *
 * TODO: This file documents what needs to be implemented in SimulationPage.tsx
 * to complete the WebSocket live voice feature.
 *
 * Status: Backend complete, frontend needs implementation
 */

// ===========================================================================
// REQUIRED FEATURES
// ===========================================================================

/**
 * 1. WebSocket Connection Management
 * - Connect to: simulationApi.getStreamUrl(sessionId)
 * - Handle connection open/close/error events
 * - Reconnection logic on disconnect
 * - Clean up on component unmount
 */

/**
 * 2. Microphone Audio Capture
 * - Use AudioContext at 16kHz sample rate
 * - Capture audio in ~100ms chunks
 * - Convert to PCM 16-bit format
 * - Base64 encode for transmission
 * - Handle browser permissions
 */

/**
 * 3. WebSocket Message Handling
 *
 * Send to server:
 * - { type: 'audio', data: 'base64Pcm', sampleRate: 16000, clientTurnId: 'uuid' }
 * - { type: 'config', patch: { injectDisfluencies: false } }
 * - { type: 'commit' } // Manual commit of partial text
 * - { type: 'close' }
 *
 * Receive from server:
 * - { type: 'partial', text: '...' } // Show in real-time
 * - { type: 'committed', text: '...', turnNumber: 4 } // Finalized transcript
 * - { type: 'classified', intent: 'PROBE', confidence: 0.85 } // Show in trace
 * - { type: 'spokenText', canonicalText: '...', spokenText: '[curious] ...', emotionTag: '[curious]' }
 * - { type: 'audio', data: 'base64Mp3' } // Play immediately
 * - { type: 'dropped', reason: 'superseded', turnNumber: 4 } // Show warning
 * - { type: 'complete', isComplete: true } // Session ended
 * - { type: 'error', message: '...', code: '...' } // Handle gracefully
 */

/**
 * 4. Audio Playback
 * - Decode base64 MP3 from server
 * - Create audio element or use Web Audio API
 * - Queue audio if multiple chunks arrive
 * - Show speaking indicator while playing
 */

/**
 * 5. UI State Management
 *
 * State to track:
 * - connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error'
 * - isRecording: boolean
 * - isSpeaking: boolean // Bot is speaking
 * - partialTranscript: string
 * - messages: Array<{ sender: 'scammer' | 'victim', text: string, turnNumber: number }>
 * - currentIntent: { intent: string, confidence: number } | null
 * - lastEmotionTag: string | null
 * - droppedReplies: Array<{ turnNumber: number, reason: string }>
 * - error: string | null
 */

/**
 * 6. Trace Panel (Debug View)
 *
 * Show in a collapsible panel:
 * - Latest partial transcript
 * - Latest committed transcript with turn number
 * - Classified intent with confidence
 * - Emotion tag applied
 * - Canonical vs spoken text diff
 * - Dropped replies list
 * - WebSocket connection status
 * - Audio chunks sent/received counter
 */

/**
 * 7. Mode Toggle
 * - Toggle between:
 *   a) REST push-to-talk (existing functionality)
 *   b) WebSocket live voice (new functionality)
 * - Preserve existing push-to-talk as fallback
 */

/**
 * 8. Configuration Controls
 * - Toggles for pipeline features:
 *   - Enable/disable disfluencies
 *   - Enable/disable emotion tags
 *   - Enable/disable overtalk guard
 * - Send config updates via WebSocket { type: 'config', patch: {...} }
 */

// ===========================================================================
// IMPLEMENTATION PSEUDOCODE
// ===========================================================================

/**
 * Example React implementation structure:
 */

/*
interface VoiceStreamState {
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  isRecording: boolean;
  isSpeaking: boolean;
  partialTranscript: string;
  messages: Array<{ sender: 'scammer' | 'victim'; text: string; turnNumber: number }>;
  currentIntent: { intent: string; confidence: number } | null;
  lastEmotionTag: string | null;
  droppedReplies: Array<{ turnNumber: number; reason: string }>;
  error: string | null;
  mode: 'rest' | 'websocket';
}

function SimulationPage() {
  const [streamState, setStreamState] = useState<VoiceStreamState>({
    connectionStatus: 'disconnected',
    isRecording: false,
    isSpeaking: false,
    partialTranscript: '',
    messages: [],
    currentIntent: null,
    lastEmotionTag: null,
    droppedReplies: [],
    error: null,
    mode: 'rest',
  });

  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Connect to WebSocket
  const connectWebSocket = useCallback(async (sessionId: string) => {
    const wsUrl = simulationApi.getStreamUrl(sessionId);
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setStreamState(prev => ({ ...prev, connectionStatus: 'connected', error: null }));
    };

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      handleWebSocketMessage(message);
    };

    ws.onerror = (error) => {
      setStreamState(prev => ({ ...prev, connectionStatus: 'error', error: 'Connection failed' }));
    };

    ws.onclose = () => {
      setStreamState(prev => ({ ...prev, connectionStatus: 'disconnected' }));
    };

    wsRef.current = ws;
  }, []);

  // Handle incoming WebSocket messages
  const handleWebSocketMessage = useCallback((message: any) => {
    switch (message.type) {
      case 'partial':
        setStreamState(prev => ({ ...prev, partialTranscript: message.text }));
        break;

      case 'committed':
        setStreamState(prev => ({
          ...prev,
          messages: [...prev.messages, { sender: 'scammer', text: message.text, turnNumber: message.turnNumber }],
          partialTranscript: '',
        }));
        break;

      case 'classified':
        setStreamState(prev => ({
          ...prev,
          currentIntent: { intent: message.intent, confidence: message.confidence },
        }));
        break;

      case 'spokenText':
        setStreamState(prev => ({
          ...prev,
          messages: [...prev.messages, { sender: 'victim', text: message.canonicalText, turnNumber: 0 }],
          lastEmotionTag: message.emotionTag,
        }));
        break;

      case 'audio':
        playAudio(message.data);
        break;

      case 'dropped':
        setStreamState(prev => ({
          ...prev,
          droppedReplies: [...prev.droppedReplies, { turnNumber: message.turnNumber, reason: message.reason }],
        }));
        break;

      case 'error':
        setStreamState(prev => ({ ...prev, error: message.message }));
        break;

      default:
        console.warn('Unknown message type:', message.type);
    }
  }, []);

  // Start recording from microphone
  const startRecording = useCallback(async () => {
    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Create AudioContext at 16kHz
      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;

      // Create audio processor
      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcm16 = convertToPCM16(inputData);
        const base64Audio = arrayBufferToBase64(pcm16);

        // Send to WebSocket
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: 'audio',
            data: base64Audio,
            sampleRate: 16000,
            clientTurnId: crypto.randomUUID(),
          }));
        }
      };

      source.connect(processor);
      processor.connect(audioContext.destination);

      setStreamState(prev => ({ ...prev, isRecording: true }));
    } catch (error) {
      console.error('Failed to start recording:', error);
      setStreamState(prev => ({ ...prev, error: 'Microphone access denied' }));
    }
  }, []);

  // Stop recording
  const stopRecording = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    setStreamState(prev => ({ ...prev, isRecording: false }));
  }, []);

  // Play received audio
  const playAudio = useCallback(async (base64Data: string) => {
    try {
      setStreamState(prev => ({ ...prev, isSpeaking: true }));

      const audioData = atob(base64Data);
      const arrayBuffer = new Uint8Array(audioData.length);
      for (let i = 0; i < audioData.length; i++) {
        arrayBuffer[i] = audioData.charCodeAt(i);
      }

      const blob = new Blob([arrayBuffer], { type: 'audio/mp3' });
      const audioUrl = URL.createObjectURL(blob);
      const audio = new Audio(audioUrl);

      audio.onended = () => {
        setStreamState(prev => ({ ...prev, isSpeaking: false }));
        URL.revokeObjectURL(audioUrl);
      };

      await audio.play();
    } catch (error) {
      console.error('Failed to play audio:', error);
      setStreamState(prev => ({ ...prev, isSpeaking: false }));
    }
  }, []);

  // Helper: Convert Float32Array to PCM16
  const convertToPCM16 = (float32: Float32Array): ArrayBuffer => {
    const pcm16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16.buffer;
  };

  // Helper: ArrayBuffer to Base64
  const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      stopRecording();
    };
  }, [stopRecording]);

  return (
    <div>
      {/* Mode toggle: REST vs WebSocket *\/}
      <button onClick={() => setStreamState(prev => ({ ...prev, mode: prev.mode === 'rest' ? 'websocket' : 'rest' }))}>
        Mode: {streamState.mode}
      </button>

      {streamState.mode === 'websocket' && (
        <>
          {/* WebSocket controls *\/}
          <button onClick={() => connectWebSocket(sessionId)}>Connect</button>
          <button onClick={startRecording} disabled={!streamState.connectionStatus === 'connected'}>Start Recording</button>
          <button onClick={stopRecording}>Stop Recording</button>

          {/* Status indicators *\/}
          <div>Status: {streamState.connectionStatus}</div>
          <div>Recording: {streamState.isRecording ? 'Yes' : 'No'}</div>
          <div>Speaking: {streamState.isSpeaking ? 'Yes' : 'No'}</div>

          {/* Partial transcript *\/}
          <div>Partial: {streamState.partialTranscript}</div>

          {/* Messages *\/}
          {streamState.messages.map((msg, i) => (
            <div key={i}>
              <strong>{msg.sender}:</strong> {msg.text}
            </div>
          ))}

          {/* Trace panel *\/}
          <details>
            <summary>Debug Trace</summary>
            <div>Intent: {streamState.currentIntent?.intent} ({streamState.currentIntent?.confidence})</div>
            <div>Emotion: {streamState.lastEmotionTag}</div>
            <div>Dropped: {streamState.droppedReplies.length}</div>
          </details>
        </>
      )}

      {/* Keep existing REST mode UI *\/}
      {streamState.mode === 'rest' && (
        <div>
          {/* Existing push-to-talk implementation *\/}
        </div>
      )}
    </div>
  );
}
*/

// ===========================================================================
// DEPENDENCIES NEEDED
// ===========================================================================

/**
 * No additional npm packages required!
 * - WebSocket API is native in browsers
 * - AudioContext is native Web Audio API
 * - All functionality uses browser built-ins
 */

// ===========================================================================
// TESTING APPROACH
// ===========================================================================

/**
 * 1. Manual Browser Testing:
 * - Open SimulationPage in browser
 * - Click "Connect" button
 * - Click "Start Recording" and speak
 * - Verify partial transcripts appear
 * - Verify victim response plays back
 * - Check trace panel shows intent/emotion
 *
 * 2. Test Cases:
 * - Microphone permission denied
 * - WebSocket connection failure
 * - WebSocket reconnection after disconnect
 * - Audio playback queue when multiple chunks arrive
 * - Dropped reply handling
 * - Mode toggle between REST and WebSocket
 * - Config changes (disable disfluencies, etc.)
 */

// ===========================================================================
// BROWSER COMPATIBILITY
// ===========================================================================

/**
 * Required browser features:
 * - WebSocket API (all modern browsers)
 * - MediaDevices.getUserMedia (requires HTTPS in production)
 * - AudioContext (all modern browsers)
 * - Crypto.randomUUID (modern browsers, polyfill available)
 *
 * Minimum browser versions:
 * - Chrome 76+
 * - Firefox 68+
 * - Safari 14+
 * - Edge 79+
 */
