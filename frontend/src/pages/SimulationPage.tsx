import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { simulationApi } from '@/lib/api/simulation';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';

const SCENARIOS = [
  { type: 'INVESTMENT_OPPORTUNITY', title: 'Investment Opportunity', emoji: '💰', desc: 'Exclusive high-return investment scam' },
  { type: 'TAX_AUTHORITY', title: 'Tax Authority', emoji: '🏛️', desc: 'Impersonating government tax department' },
  { type: 'TECH_SUPPORT', title: 'Tech Support', emoji: '🔒', desc: 'Fake bank security department' },
  { type: 'URGENT_TRANSFER', title: 'Urgent Transfer', emoji: '🚨', desc: 'Family emergency requiring immediate transfer' },
];

export default function SimulationPage() {
  const [step, setStep] = useState<'persona' | 'scenario' | 'chat' | 'debrief'>('persona');
  const [selectedPersona, setSelectedPersona] = useState<any>(null);
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  // WebSocket live voice state
  const [wsVoiceMode, setWsVoiceMode] = useState<'rest' | 'websocket'>('rest');
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [partialTranscript, setPartialTranscript] = useState('');
  const [currentIntent, setCurrentIntent] = useState<{ intent: string; confidence: number } | null>(null);
  const [lastEmotionTag, setLastEmotionTag] = useState<string | null>(null);
  const [droppedReplies, setDroppedReplies] = useState<Array<{ turnNumber: number; reason: string }>>([]);
  const [showTrace, setShowTrace] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Fetch personas
  const { data: personas, isLoading: personasLoading } = useQuery({
    queryKey: ['simulation-personas'],
    queryFn: () => simulationApi.getPersonas(),
  });

  // Start session mutation
  const startSessionMutation = useMutation({
    mutationFn: simulationApi.startSession,
    onSuccess: (data) => {
      setSessionId(data.id);
      setMessages([]);
      setStep('chat');
    },
  });

  // Respond mutation
  const respondMutation = useMutation({
    mutationFn: simulationApi.respond,
    onSuccess: (data) => {
      setMessages(prev => [
        ...prev,
        { sender: 'VICTIM', content: data.victimMessage.content, timestamp: new Date() },
      ]);
      setIsTyping(false);
      queryClient.invalidateQueries({ queryKey: ['simulation-extractions', sessionId] });

      if (data.isComplete) {
        setTimeout(() => setStep('debrief'), 2000);
      }
    },
    onError: (error: Error) => {
      setIsTyping(false);
      setMessages(prev => [
        ...prev,
        { sender: 'SYSTEM', content: `Error: ${error.message}`, timestamp: new Date() },
      ]);
    },
  });

  // Voice respond mutation
  const voiceRespondMutation = useMutation({
    mutationFn: ({ sessionId, audioBlob }: { sessionId: string; audioBlob: Blob }) =>
      simulationApi.respondWithVoice(sessionId, audioBlob),
    onSuccess: (data) => {
      // Add both scammer's transcribed message AND victim's response
      setMessages(prev => [
        ...prev,
        { sender: 'SCAMMER', content: data.scammerMessage, timestamp: new Date() },
        { sender: 'VICTIM', content: data.victimMessage.content, timestamp: new Date(), hasAudio: true },
      ]);
      setIsTyping(false);
      setIsPlaying(true);
      queryClient.invalidateQueries({ queryKey: ['simulation-extractions', sessionId] });

      // Play audio response
      if (data.audio) {
        const audioBlob = base64ToBlob(data.audio, 'audio/mpeg');
        const audioUrl = URL.createObjectURL(audioBlob);

        if (audioRef.current) {
          audioRef.current.src = audioUrl;
          audioRef.current.play()
            .then(() => {
              audioRef.current!.onended = () => {
                setIsPlaying(false);
                URL.revokeObjectURL(audioUrl);
              };
            })
            .catch((error) => {
              console.error('Audio playback failed:', error);
              setIsPlaying(false);
            });
        }
      }

      if (data.isComplete) {
        setTimeout(() => setStep('debrief'), 2000);
      }
    },
    onError: (error: Error) => {
      setIsTyping(false);
      setIsRecording(false);
      setMessages(prev => [
        ...prev,
        { sender: 'SYSTEM', content: `Voice error: ${error.message}`, timestamp: new Date() },
      ]);
    },
  });

  // Complete session mutation
  const completeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => simulationApi.completeSession(sessionId),
    onSuccess: (data) => {
      // Invalidate debrief query to refresh case data
      queryClient.invalidateQueries({ queryKey: ['simulation-debrief', sessionId] });

      // Show notification about case creation
      if (data.caseCreated) {
        setMessages(prev => [
          ...prev,
          {
            sender: 'SYSTEM',
            content: `✅ Simulation completed! Case created with ${data.extractionCount} artefact(s).`,
            timestamp: new Date()
          },
        ]);
      } else {
        setMessages(prev => [
          ...prev,
          {
            sender: 'SYSTEM',
            content: `✅ Simulation completed. No artefacts extracted - no case created.`,
            timestamp: new Date()
          },
        ]);
      }

      // Navigate to debrief after a short delay
      setTimeout(() => setStep('debrief'), 1500);
    },
    onError: (error: Error) => {
      setMessages(prev => [
        ...prev,
        { sender: 'SYSTEM', content: `Error completing session: ${error.message}`, timestamp: new Date() },
      ]);
    },
  });

  // Helper function to convert base64 to Blob
  const base64ToBlob = (base64: string, mimeType: string): Blob => {
    const byteCharacters = atob(base64);
    const byteArrays = [];
    for (let i = 0; i < byteCharacters.length; i++) {
      byteArrays.push(byteCharacters.charCodeAt(i));
    }
    return new Blob([new Uint8Array(byteArrays)], { type: mimeType });
  };

  // Start recording audio
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Check for supported MIME types and use the best one
      const mimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/wav',
      ];

      let selectedMimeType = '';
      for (const mimeType of mimeTypes) {
        if (MediaRecorder.isTypeSupported(mimeType)) {
          selectedMimeType = mimeType;
          break;
        }
      }

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: selectedMimeType || undefined,
      });

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: selectedMimeType || 'audio/webm'
        });
        stream.getTracks().forEach(track => track.stop());

        // Check if blob has data
        if (audioBlob.size === 0) {
          console.error('Audio blob is empty');
          alert('Recording failed - no audio data captured');
          return;
        }

        console.log('Audio recorded:', {
          size: audioBlob.size,
          type: audioBlob.type,
        });

        if (!sessionId) return;

        // Send to backend
        setIsTyping(true);
        voiceRespondMutation.mutate({ sessionId, audioBlob });
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Error starting recording:', error);
      alert('Microphone access denied or not available');
    }
  };

  // Stop recording audio
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // WebSocket Live Voice Functions
  const connectWebSocket = async () => {
    if (!sessionId || wsRef.current) return;

    try {
      const wsUrl = simulationApi.getStreamUrl(sessionId);
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setWsConnected(true);
        setWsError(null);
        console.log('WebSocket connected');
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          handleWebSocketMessage(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setWsError('Connection error');
      };

      ws.onclose = () => {
        setWsConnected(false);
        console.log('WebSocket disconnected');
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
      setWsError('Failed to connect');
    }
  };

  const disconnectWebSocket = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    stopWebSocketRecording();
    setWsConnected(false);
  };

  const handleWebSocketMessage = (message: any) => {
    switch (message.type) {
      case 'partial':
        setPartialTranscript(message.text);
        break;

      case 'committed':
        setMessages(prev => [
          ...prev,
          { sender: 'SCAMMER', content: message.text, turnNumber: message.turnNumber, timestamp: new Date() },
        ]);
        setPartialTranscript('');
        break;

      case 'classified':
        setCurrentIntent({ intent: message.intent, confidence: message.confidence });
        break;

      case 'spokenText':
        setMessages(prev => [
          ...prev,
          { sender: 'VICTIM', content: message.canonicalText, turnNumber: 0, timestamp: new Date() },
        ]);
        setLastEmotionTag(message.emotionTag);
        break;

      case 'audio':
        playWebSocketAudio(message.data);
        break;

      case 'dropped':
        setDroppedReplies(prev => [
          ...prev,
          { turnNumber: message.turnNumber, reason: message.reason },
        ]);
        break;

      case 'complete':
        if (message.isComplete) {
          setTimeout(() => setStep('debrief'), 2000);
        }
        break;

      case 'error':
        setWsError(message.message);
        setMessages(prev => [
          ...prev,
          { sender: 'SYSTEM', content: `Error: ${message.message}`, timestamp: new Date() },
        ]);
        break;

      default:
        console.warn('Unknown WebSocket message type:', message.type);
    }
  };

  const startWebSocketRecording = async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      alert('WebSocket not connected');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Create AudioContext at 16kHz for Scribe compatibility
      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      audioProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const inputData = e.inputBuffer.getChannelData(0);
          const pcm16 = convertToPCM16(inputData);
          const base64Audio = arrayBufferToBase64(pcm16);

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

      setIsRecording(true);
    } catch (error) {
      console.error('Failed to start WebSocket recording:', error);
      alert('Microphone access denied');
    }
  };

  const stopWebSocketRecording = () => {
    if (audioProcessorRef.current) {
      audioProcessorRef.current.disconnect();
      audioProcessorRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    setIsRecording(false);
  };

  const convertToPCM16 = (float32: Float32Array): ArrayBuffer => {
    const pcm16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return pcm16.buffer;
  };

  const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const playWebSocketAudio = async (base64Data: string) => {
    try {
      setIsPlaying(true);
      const audioBlob = base64ToBlob(base64Data, 'audio/mp3');
      const audioUrl = URL.createObjectURL(audioBlob);

      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        await audioRef.current.play();
        audioRef.current.onended = () => {
          setIsPlaying(false);
          URL.revokeObjectURL(audioUrl);
        };
      }
    } catch (error) {
      console.error('Failed to play WebSocket audio:', error);
      setIsPlaying(false);
    }
  };

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      disconnectWebSocket();
    };
  }, []);

  // Initialize audio element
  useEffect(() => {
    audioRef.current = new Audio();
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Get extractions
  const { data: extractions = [] } = useQuery({
    queryKey: ['simulation-extractions', sessionId],
    queryFn: () => simulationApi.getExtractions(sessionId!),
    enabled: !!sessionId && step === 'chat',
    refetchInterval: 2000,
  });

  // Get debrief
  const { data: debrief } = useQuery({
    queryKey: ['simulation-debrief', sessionId],
    queryFn: () => simulationApi.getDebrief(sessionId!),
    enabled: !!sessionId && step === 'debrief',
  });

  const handlePersonaSelect = (persona: any) => {
    setSelectedPersona(persona);
    setStep('scenario');
  };

  const handleScenarioSelect = (scenarioType: string) => {
    setSelectedScenario(scenarioType);
    startSessionMutation.mutate({
      personaId: selectedPersona.id,
      scenarioType,
    });
  };

  const handleSend = () => {
    if (!inputValue.trim() || !sessionId || isTyping) return;

    setMessages(prev => [
      ...prev,
      { sender: 'SCAMMER', content: inputValue, timestamp: new Date() },
    ]);

    setInputValue('');
    setIsTyping(true);

    respondMutation.mutate({
      sessionId,
      message: inputValue,
    });
  };

  const handleTryAgain = () => {
    setStep('persona');
    setSessionId(null);
    setSelectedPersona(null);
    setSelectedScenario(null);
    setMessages([]);
  };

  return (
    <div className="min-h-full bg-gradient-to-br from-purple-600 to-indigo-700 p-6">
      {/* Banner */}
      <div className="max-w-7xl mx-auto mb-6 bg-purple-900 text-white px-6 py-3 rounded-lg shadow-lg text-center font-bold">
        🎮 INTERACTIVE SIMULATION - Try Social Engineering Tactics
      </div>

      {/* Persona Selection */}
      {step === 'persona' && (
        <div className="max-w-6xl mx-auto">
          <h1 className="text-4xl font-bold text-white mb-8 text-center">Choose Your Victim Persona</h1>
          {personasLoading ? (
            <div className="text-center text-white">Loading personas...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {personas?.map((persona: any) => (
                <button
                  key={persona.id}
                  onClick={() => handlePersonaSelect(persona)}
                  className="bg-white rounded-xl p-6 shadow-xl hover:shadow-2xl transform hover:scale-105 transition-all text-left"
                >
                  <div className="flex items-center gap-4 mb-4">
                    <div className="w-16 h-16 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-2xl text-white font-bold">
                      {persona.name.split(' ').map((n: string) => n[0]).join('')}
                    </div>
                    <div>
                      <h3 className="font-bold text-lg">{persona.name}</h3>
                      <p className="text-sm text-gray-500">{persona.occupation}</p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{persona.backstory}</p>
                  <div className="flex gap-2 flex-wrap">
                    <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded">Trust: {persona.trustLevel}</span>
                    <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded">Tech: {persona.techLiteracy}</span>
                    <span className="text-xs px-2 py-1 bg-orange-100 text-orange-700 rounded">Urgency: {persona.urgencySensitivity}</span>
                    <span className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded font-semibold">{getLanguageLabel(persona.languageStyle)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scenario Selection */}
      {step === 'scenario' && (
        <div className="max-w-4xl mx-auto">
          <button
            onClick={() => setStep('persona')}
            className="text-white mb-6 hover:underline"
          >
            ← Back to personas
          </button>
          <h1 className="text-4xl font-bold text-white mb-4 text-center">Choose Your Scam Scenario</h1>
          <p className="text-white text-center mb-8">Selected: {selectedPersona?.name}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {SCENARIOS.map((scenario) => (
              <button
                key={scenario.type}
                onClick={() => handleScenarioSelect(scenario.type)}
                className="bg-white rounded-xl p-8 shadow-xl hover:shadow-2xl transform hover:scale-105 transition-all text-left"
              >
                <div className="text-5xl mb-4">{scenario.emoji}</div>
                <h3 className="font-bold text-xl mb-2">{scenario.title}</h3>
                <p className="text-gray-600">{scenario.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Chat Interface */}
      {step === 'chat' && selectedPersona && (
        <div className="max-w-7xl mx-auto flex gap-6">
          {/* iPhone Mockup */}
          <div className="flex-1 max-w-md mx-auto">
            <div className="bg-black rounded-[3rem] p-4 shadow-2xl">
              <div className="bg-white rounded-[2.5rem] overflow-hidden h-[700px] flex flex-col">
                {/* Top Bar */}
                <div className="bg-gray-100 px-4 py-3 border-b">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-white font-bold">
                      {selectedPersona.name.split(' ').map((n: string) => n[0]).join('')}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-sm">{selectedPersona.name}</div>
                      <div className="text-xs text-gray-500">
                        {isTyping ? 'typing...' : isPlaying ? '🔊 speaking...' : wsConnected ? '🔴 Live' : 'Active'}
                      </div>
                    </div>
                    <button
                      onClick={() => setShowTrace(!showTrace)}
                      className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded hover:bg-purple-200"
                      title="Toggle debug trace"
                    >
                      🔍
                    </button>
                  </div>

                  {/* Mode Selector */}
                  <div className="flex gap-1 text-xs mb-2">
                    <button
                      onClick={() => { setVoiceMode(false); setWsVoiceMode('rest'); }}
                      className={`flex-1 px-2 py-1 rounded ${
                        !voiceMode ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      Text
                    </button>
                    <button
                      onClick={() => { setVoiceMode(true); setWsVoiceMode('rest'); disconnectWebSocket(); }}
                      className={`flex-1 px-2 py-1 rounded ${
                        voiceMode && wsVoiceMode === 'rest' ? 'bg-blue-500 text-white' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      Voice
                    </button>
                    <button
                      onClick={() => { setVoiceMode(true); setWsVoiceMode('websocket'); }}
                      className={`flex-1 px-2 py-1 rounded ${
                        voiceMode && wsVoiceMode === 'websocket' ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      Live
                    </button>
                  </div>

                  {/* WebSocket Controls */}
                  {voiceMode && wsVoiceMode === 'websocket' && (
                    <div className="text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                          <span className="text-gray-600">{wsConnected ? 'Connected' : 'Disconnected'}</span>
                        </div>
                        <button
                          onClick={wsConnected ? disconnectWebSocket : connectWebSocket}
                          className={`px-2 py-1 rounded ${
                            wsConnected ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                          }`}
                        >
                          {wsConnected ? 'Disconnect' : 'Connect'}
                        </button>
                      </div>
                      {partialTranscript && (
                        <div className="text-gray-500 italic">Hearing: "{partialTranscript}"</div>
                      )}
                      {wsError && (
                        <div className="text-red-600">⚠️ {wsError}</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.sender === 'SCAMMER' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                        msg.sender === 'SCAMMER'
                          ? 'bg-blue-500 text-white'
                          : msg.sender === 'SYSTEM'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-gray-200 text-black'
                      }`}>
                        <div className="text-sm whitespace-pre-wrap" dangerouslySetInnerHTML={{
                          __html: highlightCredentials(msg.content)
                        }} />
                        {msg.hasAudio && msg.sender === 'VICTIM' && (
                          <div className="mt-1 flex items-center gap-1 text-xs opacity-75">
                            <Volume2 className="w-3 h-3" />
                            <span>Voice message</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {isTyping && (
                    <div className="flex justify-start">
                      <div className="bg-gray-200 rounded-2xl px-4 py-2">
                        <div className="flex gap-1">
                          <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                          <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}} />
                          <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.4s'}} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Input */}
                <div className="border-t p-3 bg-gray-50">
                  {voiceMode ? (
                    <div className="flex flex-col items-center gap-2">
                      {wsVoiceMode === 'websocket' ? (
                        // WebSocket Live Streaming Mode
                        <>
                          <button
                            onClick={isRecording ? stopWebSocketRecording : startWebSocketRecording}
                            disabled={!wsConnected || isTyping || isPlaying}
                            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
                              isRecording
                                ? 'bg-red-500 text-white scale-110 shadow-lg'
                                : 'bg-green-500 text-white hover:bg-green-600'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {isRecording ? (
                              <div className="relative">
                                <Mic className="w-8 h-8" />
                                <div className="absolute -inset-2 bg-red-500 rounded-full opacity-50 animate-ping" />
                              </div>
                            ) : (
                              <Mic className="w-8 h-8" />
                            )}
                          </button>
                          <div className="text-xs text-gray-600 text-center">
                            {!wsConnected ? 'Connect first' : isRecording ? '🔴 Streaming... Click to stop' : 'Click to start live streaming'}
                          </div>
                        </>
                      ) : (
                        // REST Push-to-Talk Mode
                        <>
                          <button
                            onMouseDown={startRecording}
                            onMouseUp={stopRecording}
                            onTouchStart={startRecording}
                            onTouchEnd={stopRecording}
                            disabled={isTyping || isPlaying}
                            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
                              isRecording
                                ? 'bg-red-500 text-white scale-110 shadow-lg animate-pulse'
                                : 'bg-blue-500 text-white hover:bg-blue-600'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {isRecording ? (
                              <div className="relative">
                                <Mic className="w-8 h-8" />
                                <div className="absolute -inset-2 bg-red-500 rounded-full opacity-50 animate-ping" />
                              </div>
                            ) : (
                              <Mic className="w-8 h-8" />
                            )}
                          </button>
                          <div className="text-xs text-gray-600 text-center">
                            {isRecording ? '🔴 Recording... Release to send' : 'Hold to record voice message'}
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                        placeholder="Type as the scammer..."
                        className="flex-1 px-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={isTyping}
                      />
                      <button
                        onClick={handleSend}
                        disabled={!inputValue.trim() || isTyping}
                        className="w-10 h-10 bg-blue-500 text-white rounded-full flex items-center justify-center disabled:opacity-50"
                      >
                        ⬆
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Extraction Panel */}
          <div className="w-80 bg-white rounded-xl p-6 shadow-xl max-h-[700px] overflow-y-auto">
            <h3 className="font-bold text-lg mb-4">🎯 Live Intelligence Extraction</h3>
            <div className="text-sm text-gray-600 mb-4">{extractions.length} artefacts captured</div>

            {/* Debug Trace Panel */}
            {showTrace && (
              <div className="mb-6 p-4 bg-purple-50 rounded-lg border border-purple-200">
                <h4 className="font-semibold text-sm mb-3 text-purple-900">🔍 Debug Trace</h4>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-semibold">Intent:</span>{' '}
                    {currentIntent ? (
                      <>
                        {currentIntent.intent}{' '}
                        <span className="text-gray-500">({(currentIntent.confidence * 100).toFixed(0)}%)</span>
                      </>
                    ) : (
                      <span className="text-gray-400">None yet</span>
                    )}
                  </div>
                  <div>
                    <span className="font-semibold">Emotion:</span>{' '}
                    {lastEmotionTag || <span className="text-gray-400">None</span>}
                  </div>
                  <div>
                    <span className="font-semibold">WebSocket:</span>{' '}
                    <span className={wsConnected ? 'text-green-600' : 'text-red-600'}>
                      {wsConnected ? 'Connected' : 'Disconnected'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold">Dropped:</span>{' '}
                    {droppedReplies.length > 0 ? (
                      <span className="text-orange-600">{droppedReplies.length} replies</span>
                    ) : (
                      <span className="text-green-600">None</span>
                    )}
                  </div>
                  {droppedReplies.length > 0 && (
                    <div className="mt-2 text-xs text-orange-600">
                      {droppedReplies.map((d, i) => (
                        <div key={i}>Turn {d.turnNumber}: {d.reason}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {extractions.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  <p>No credentials extracted yet...</p>
                  <p className="text-xs mt-2">Try asking for account details!</p>
                </div>
              ) : (
                extractions.map((ext: any) => (
                  <div key={ext.id} className="bg-gray-50 rounded-lg p-4 border animate-slideIn">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm">{getTypeIcon(ext.type)} {ext.type}</span>
                      <span className="text-xs bg-gray-200 px-2 py-1 rounded">Turn {ext.turnNumber}</span>
                    </div>
                    <div className="font-mono text-sm bg-white p-2 rounded mb-2">{maskValue(ext.value, ext.type)}</div>
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-green-600 font-semibold">✓ Captured</div>
                      <div className="text-xs text-gray-500">{Math.round(ext.confidence * 100)}%</div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Finish Simulation Button */}
            <div className="mt-6 pt-6 border-t">
              <button
                onClick={() => sessionId && completeSessionMutation.mutate(sessionId)}
                disabled={completeSessionMutation.isPending || isTyping || isRecording}
                className="w-full bg-gradient-to-r from-green-500 to-green-600 text-white py-3 px-4 rounded-lg font-semibold hover:from-green-600 hover:to-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
              >
                {completeSessionMutation.isPending ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Finishing...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    ✅ Finish Simulation
                  </span>
                )}
              </button>
              <p className="text-xs text-gray-500 text-center mt-2">
                {extractions.length > 0
                  ? `Will create case with ${extractions.length} artefact(s)`
                  : 'No case will be created (no artefacts)'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Debrief */}
      {step === 'debrief' && debrief && (
        <div className="max-w-4xl mx-auto bg-white rounded-xl p-8 shadow-2xl">
          <h1 className="text-3xl font-bold mb-6">📊 Simulation Complete</h1>

          <div className="grid grid-cols-2 gap-6 mb-8">
            <div className="bg-blue-50 rounded-lg p-6">
              <div className="text-4xl font-bold text-blue-600 mb-2">{debrief.extractions.total}</div>
              <div className="text-sm text-gray-600">Credentials Extracted</div>
            </div>
            <div className="bg-purple-50 rounded-lg p-6">
              <div className="text-4xl font-bold text-purple-600 mb-2">{debrief.session.turnCount}</div>
              <div className="text-sm text-gray-600">Conversation Turns</div>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="font-bold mb-3">Manipulation Tactics Used</h3>
            <div className="flex flex-wrap gap-2">
              {Object.entries(debrief.manipulationTactics || {}).map(([tactic, count]: [string, any]) => (
                <span key={tactic} className="px-4 py-2 bg-orange-100 text-orange-700 rounded-full text-sm font-semibold">
                  {tactic}: {count}
                </span>
              ))}
            </div>
          </div>

          <div className="mb-8">
            <h3 className="font-bold mb-3">Extracted Artefacts</h3>
            {debrief.extractions.timeline.map((ext: any, idx: number) => (
              <div key={idx} className="flex items-center gap-3 mb-2 text-sm">
                <span className="text-gray-500">Turn {ext.turnNumber}</span>
                <span className="font-semibold">{ext.type}</span>
                <span className="font-mono text-gray-600">{ext.value}</span>
              </div>
            ))}
          </div>

          {/* Closed-loop demo: Link to dashboard case */}
          {debrief.case && (
            <div className="mb-4 p-4 bg-green-50 border-2 border-green-200 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-green-800 mb-1">✅ Intelligence Captured Successfully</div>
                  <div className="text-sm text-green-700">
                    Case <span className="font-mono font-semibold">{debrief.case.caseNumber}</span> created in dashboard
                  </div>
                </div>
                <button
                  onClick={() => navigate(`/cases/${debrief.case.id}`)}
                  className="bg-green-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-green-700 transition flex items-center gap-2"
                >
                  📊 View in Dashboard
                </button>
              </div>
            </div>
          )}

          <button
            onClick={handleTryAgain}
            className="w-full bg-blue-500 text-white py-3 rounded-lg font-semibold hover:bg-blue-600 transition"
          >
            🔄 Try Again with Different Persona
          </button>
        </div>
      )}
    </div>
  );
}

function highlightCredentials(text: string): string {
  // Highlight FPS IDs (with or without label)
  let highlighted = text.replace(/(?:FPS\s?ID|FPSID|FPS)[\s:]*(\d{4}[\s-]?\d{4})/gi,
    (match) => `<mark class="bg-yellow-200 font-bold px-1">${match}</mark>`);

  // Highlight standalone FPS patterns (8 digits with space/dash)
  highlighted = highlighted.replace(/(?:^|[^\d])(\d{4}[\s-]\d{4})(?:[^\d]|$)/g,
    (match, digits) => match.replace(digits, `<mark class="bg-yellow-200 font-bold px-1">${digits}</mark>`));

  // Highlight account numbers
  highlighted = highlighted.replace(/\b\d{3,4}[-\s]?\d{6,8}[-\s]?\d{3,4}\b/g,
    '<mark class="bg-yellow-200 font-bold px-1">$&</mark>');

  // Highlight phone numbers
  highlighted = highlighted.replace(/\+\d{2,3}[\s-]?\d{8,10}/g,
    '<mark class="bg-yellow-200 font-bold px-1">$&</mark>');

  // Highlight HK phone numbers without +
  highlighted = highlighted.replace(/(?:phone|mobile|tel|call|contact)[\s:]+([2-9]\d{3}[\s-]?\d{4})/gi,
    (match) => `<mark class="bg-yellow-200 font-bold px-1">${match}</mark>`);

  // Highlight URLs
  highlighted = highlighted.replace(/https?:\/\/[^\s]+/g,
    '<mark class="bg-blue-200 font-bold px-1">$&</mark>');

  // Highlight email addresses
  highlighted = highlighted.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    '<mark class="bg-blue-200 font-bold px-1">$&</mark>');

  // Highlight recipient names (after "send to", "recipient", etc.)
  highlighted = highlighted.replace(/(?:send to|recipient|payee|transfer to|pay to)[\s:]+([A-Z][A-Za-z\s&.'-]+)/gi,
    (match) => `<mark class="bg-green-200 font-bold px-1">${match}</mark>`);

  return highlighted;
}

function getTypeIcon(type: string): string {
  const icons: Record<string, string> = {
    ACCOUNT: '🏦',
    WALLET: '₿',
    URL: '🔗',
    PHONE: '📞',
    EMAIL: '📧',
    PAYMENT_DETAIL: '💳',
    FPS_ID: '💸',
    RECIPIENT_NAME: '👤',
    CRYPTO_WALLET: '₿',
  };
  return icons[type] || '📄';
}

function maskValue(value: string, type: string): string {
  if ((type === 'ACCOUNT' || type === 'PHONE') && value.length > 8) {
    return value.slice(0, 4) + ' •••• ' + value.slice(-4);
  }
  return value;
}

function getLanguageLabel(languageStyle: any): string {
  const languageCode = languageStyle?.language;

  const languageMap: Record<string, string> = {
    'zh-HK': '🇭🇰 Cantonese',
    'zh-CN': '🇨🇳 Mandarin',
    'en': '🇬🇧 English',
    'en-US': '🇺🇸 English',
  };

  return languageMap[languageCode] || '🇬🇧 English';
}
