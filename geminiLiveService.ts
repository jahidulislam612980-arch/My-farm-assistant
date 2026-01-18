
import { GoogleGenAI, LiveServerMessage, Blob } from '@google/genai';
import { INPUT_SAMPLE_RATE, OUTPUT_SAMPLE_RATE, VOICE_NAME, AUDIO_MODALITIES, SYSTEM_INSTRUCTION, GEMINI_LIVE_MODEL, CHUNK_SIZE } from '../constants';
import { decode, encode, decodeAudioData, createBlob } from './audioUtils';
import { ChatMessage, MessageSender } from '../types';

interface ConnectLiveSessionOptions {
  onMessage: (message: LiveServerMessage) => void;
  onOpen: () => void;
  // @google/genai Live API's onerror callback expects an ErrorEvent.
  onError: (error: ErrorEvent) => void;
  onClose: (event: CloseEvent) => void;
  onAudioData: (audioBuffer: AudioBuffer) => void;
}

let inputAudioContext: AudioContext | null = null;
let outputAudioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let scriptProcessor: ScriptProcessorNode | null = null;
let mediaStreamSource: MediaStreamAudioSourceNode | null = null;
let nextStartTime = 0;
const playingAudioSources = new Set<AudioBufferSourceNode>();
// Fix: Correctly infer the type of liveSessionPromise to be Promise<Session>
// LiveSession is not directly exported; infer its type from the connect method.
// Correct type should be `Promise<Session>`, not `Promise<Promise<Session>>`.
let liveSessionPromise: ReturnType<GoogleGenAI['live']['connect']> | null = null;

// Debug variable to track which API key source was used
export let _apiKeySourceDebug: string = "unknown";

/**
 * Retrieves the API key exclusively from process.env.API_KEY.
 * Updates a debug variable to indicate the source.
 */
export const getApiKeyFromEnvironment = (): string | undefined => {
  let apiKey: string | undefined;

  // The API key must be obtained exclusively from process.env.API_KEY.
  if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
    apiKey = process.env.API_KEY;
    _apiKeySourceDebug = "process.env.API_KEY";
  } else {
    _apiKeySourceDebug = "not_found";
  }

  // Update the debug element in index.html if it exists
  const debugElement = document.getElementById('api-key-source');
  if (debugElement) {
    debugElement.textContent = _apiKeySourceDebug;
  }

  return apiKey;
};

const initializeAudioContexts = () => {
  if (!inputAudioContext) {
    inputAudioContext = new window.AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
  }
  if (!outputAudioContext) {
    outputAudioContext = new window.AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
  }
};

const cleanupAudio = () => {
  if (scriptProcessor) {
    scriptProcessor.disconnect();
    scriptProcessor.onaudioprocess = null;
    scriptProcessor = null;
  }
  if (mediaStreamSource) {
    mediaStreamSource.disconnect();
    mediaStreamSource = null;
  }
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  if (inputAudioContext) {
    inputAudioContext.close().catch(e => console.error("Error closing input audio context:", e));
    inputAudioContext = null;
  }
  if (outputAudioContext) {
    outputAudioContext.close().catch(e => console.error("Error closing output audio context:", e));
    outputAudioContext = null;
  }
  for (const source of playingAudioSources.values()) {
    try {
      source.stop();
    } catch (e) {
      console.warn("Error stopping audio source:", e);
    }
  }
  playingAudioSources.clear();
  nextStartTime = 0;
};

export const connectLiveSession = async (options: ConnectLiveSessionOptions): Promise<void> => {
  try {
    initializeAudioContexts();
    cleanupAudio(); // Ensure clean state before connecting

    // The API key must be obtained exclusively from process.env.API_KEY.
    // getApiKeyFromEnvironment() now strictly retrieves from process.env.API_KEY.
    const actualApiKey = getApiKeyFromEnvironment();
    if (!actualApiKey) {
      const errorMsg = "API Key is missing. Please ensure process.env.API_KEY is configured.";
      console.error(errorMsg);
      // Wrap custom error in an ErrorEvent to match the onError callback signature.
      options.onError(new ErrorEvent('error', { error: new Error(errorMsg) }));
      cleanupAudio();
      return;
    }

    // CRITICAL: Create GoogleGenAI instance right before making an API call
    // to ensure it always uses the most up-to-date API key.
    const ai = new GoogleGenAI({ apiKey: actualApiKey });

    liveSessionPromise = ai.live.connect({
      model: GEMINI_LIVE_MODEL,
      callbacks: {
        onopen: () => {
          options.onOpen();
        },
        onmessage: async (message: LiveServerMessage) => {
          options.onMessage(message);

          const base64EncodedAudioString = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (base64EncodedAudioString && outputAudioContext) {
            nextStartTime = Math.max(nextStartTime, outputAudioContext.currentTime);
            try {
              const audioBuffer = await decodeAudioData(
                decode(base64EncodedAudioString),
                outputAudioContext,
                OUTPUT_SAMPLE_RATE,
                1,
              );
              options.onAudioData(audioBuffer); // Pass the decoded audio buffer to the callback

              const source = outputAudioContext.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputAudioContext.destination);
              source.addEventListener('ended', () => {
                playingAudioSources.delete(source);
              });

              source.start(nextStartTime);
              nextStartTime = nextStartTime + audioBuffer.duration;
              playingAudioSources.add(source);
            } catch (error) {
              console.error("Error decoding or playing audio:", error);
            }
          }

          const interrupted = message.serverContent?.interrupted;
          if (interrupted) {
            for (const source of playingAudioSources.values()) {
              source.stop();
              playingAudioSources.delete(source);
            }
            nextStartTime = 0;
          }
        },
        onerror: (e: ErrorEvent) => { // This 'e' is guaranteed to be an ErrorEvent
          console.error("Gemini Live API Error:", e);
          options.onError(e);
          cleanupAudio();
        },
        onclose: (e: CloseEvent) => {
          console.debug("Gemini Live API Closed:", e);
          options.onClose(e);
          cleanupAudio();
        },
      },
      config: {
        responseModalities: AUDIO_MODALITIES,
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } },
        },
        systemInstruction: SYSTEM_INSTRUCTION,
        outputAudioTranscription: {},
        inputAudioTranscription: {},
      },
    });

    // Wait for the session to connect before starting audio stream
    const session = await liveSessionPromise;

    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!inputAudioContext) {
      throw new Error("Input audio context not initialized.");
    }
    mediaStreamSource = inputAudioContext.createMediaStreamSource(stream);
    scriptProcessor = inputAudioContext.createScriptProcessor(CHUNK_SIZE, 1, 1);

    scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
      const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
      const pcmBlob = createBlob(inputData);
      // Fix: liveSessionPromise resolves to `Session`, so `activeSession` is `Session`,
      // which has the `sendRealtimeInput` method.
      liveSessionPromise!.then((activeSession) => {
        activeSession.sendRealtimeInput({ media: pcmBlob });
      }).catch(e => {
        console.error("Failed to send realtime input: ", e);
      });
    };

    mediaStreamSource.connect(scriptProcessor);
    scriptProcessor.connect(inputAudioContext.destination);

  } catch (error) {
    console.error("Failed to connect to Gemini Live session:", error);
    // When a direct Error is caught, wrap it in an ErrorEvent for consistency with the onError callback.
    options.onError(new ErrorEvent('error', { error: error }));
    cleanupAudio();
    liveSessionPromise = null;
  }
};

export const disconnectLiveSession = async (): Promise<void> => {
  if (liveSessionPromise) {
    try {
      const session = await liveSessionPromise;
      session.close();
    } catch (error) {
      console.error("Error closing live session:", error);
    } finally {
      liveSessionPromise = null;
      cleanupAudio();
    }
  } else {
    cleanupAudio();
  }
};

/**
 * Checks if a given error indicates an API key issue.
 * Accepts unknown to handle various error types consistently.
 */
export const isApiKeyError = (error: unknown): boolean => {
  // Check if it's an ErrorEvent (from Live API callbacks or custom errors)
  if (error instanceof ErrorEvent) {
    // Check the 'error' property if it's a wrapped Error object
    if (error.error instanceof Error) {
      const errorMessage = error.error.message;
      if (errorMessage.includes("Requested entity was not found.") || errorMessage.includes("API Key is missing")) {
        return true;
      }
    }
    // As a fallback, check the ErrorEvent's message itself
    if (typeof error.message === 'string' && error.message.includes("Requested entity was not found.")) {
      return true;
    }
  }
  // Check for raw Error objects (e.g., from direct `throw new Error()`)
  if (error instanceof Error) {
    if (error.message.includes("API Key is missing") || error.message.includes("Requested entity was not found.")) {
      return true;
    }
  }
  // Check for DOMException, common for network failures like 'Failed to fetch'
  if (error instanceof DOMException && error.name === "NetworkError" && error.message.includes("Failed to fetch")) {
    return true;
  }
  return false;
};