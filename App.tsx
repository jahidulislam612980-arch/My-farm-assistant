
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { LiveServerMessage } from '@google/genai';
import { connectLiveSession, disconnectLiveSession, isApiKeyError, getApiKeyFromEnvironment } from './services/geminiLiveService';
import { ChatMessage, MessageSender } from './types';
import ConversationDisplay from './components/ConversationDisplay';
import MicButton from './components/MicButton';
import ApiKeyChecker from './components/ApiKeyChecker';
import { OUTPUT_SAMPLE_RATE } from './constants';

const App: React.FC = () => {
  const [isMicrophoneActive, setIsMicrophoneActive] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [userTranscription, setUserTranscription] = useState<string>('');
  const [profXTranscription, setProfXTranscription] = useState<string>('');
  const [profXSpeaking, setProfXSpeaking] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  const messageIdCounter = useRef(0);
  const audioQueueRef = useRef<AudioBuffer[]>([]);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const currentlyPlayingSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const playAudioFromQueue = useCallback(() => {
    if (!outputAudioContextRef.current || audioQueueRef.current.length === 0) {
      return;
    }

    if (currentlyPlayingSourceRef.current) {
      // If audio is already playing, wait for it to finish or be interrupted
      return;
    }

    const audioBuffer = audioQueueRef.current.shift();
    if (audioBuffer) {
      const source = outputAudioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(outputAudioContextRef.current.destination);

      source.onended = () => {
        currentlyPlayingSourceRef.current = null;
        // Play the next audio in the queue after the current one finishes
        playAudioFromQueue();
      };

      // Ensure audio starts smoothly
      const currentTime = outputAudioContextRef.current.currentTime;
      const startTime = Math.max(nextStartTimeRef.current, currentTime);

      source.start(startTime);
      nextStartTimeRef.current = startTime + audioBuffer.duration;
      currentlyPlayingSourceRef.current = source;
      setProfXSpeaking(true);
    } else {
      setProfXSpeaking(false);
    }
  }, []);

  const handleLiveMessage = useCallback((message: LiveServerMessage) => {
    if (message.serverContent?.outputTranscription) {
      setProfXTranscription((prev) => prev + message.serverContent!.outputTranscription!.text);
    } else if (message.serverContent?.inputTranscription) {
      setUserTranscription((prev) => prev + message.serverContent!.inputTranscription!.text);
    }

    if (message.serverContent?.turnComplete) {
      if (userTranscription.trim()) {
        setMessages((prev) => [
          ...prev,
          { id: `user-${messageIdCounter.current++}`, sender: MessageSender.USER, text: userTranscription.trim() },
        ]);
      }
      if (profXTranscription.trim()) {
        setMessages((prev) => [
          ...prev,
          { id: `profX-${messageIdCounter.current++}`, sender: MessageSender.PROFX, text: profXTranscription.trim() },
        ]);
      }
      setUserTranscription('');
      setProfXTranscription('');
      setProfXSpeaking(false);
    }

    if (message.serverContent?.interrupted) {
      // Stop current playback and clear queue on interruption
      if (currentlyPlayingSourceRef.current) {
        currentlyPlayingSourceRef.current.stop();
        currentlyPlayingSourceRef.current = null;
      }
      audioQueueRef.current = [];
      nextStartTimeRef.current = 0;
      setProfXSpeaking(false);
    }
  }, [userTranscription, profXTranscription]);

  const handleAudioData = useCallback((audioBuffer: AudioBuffer) => {
    audioQueueRef.current.push(audioBuffer);
    playAudioFromQueue();
  }, [playAudioFromQueue]);

  const startConversation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // API Key check is now handled by ApiKeyChecker component.
      // We assume if hasApiKey is true, then process.env.API_KEY is properly set.
      // The GoogleGenAI constructor within connectLiveSession will use it.

      if (!outputAudioContextRef.current) {
        outputAudioContextRef.current = new window.AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      }
      await connectLiveSession({
        onOpen: () => {
          setIsMicrophoneActive(true);
          setLoading(false);
          setError(null);
        },
        onError: (errEvent) => { // This `errEvent` is an ErrorEvent from geminiLiveService
          console.error("Conversation error:", errEvent);
          // Extract the relevant message from the ErrorEvent
          const errorMessage = errEvent.error instanceof Error ? errEvent.error.message : errEvent.message;
          setError(errorMessage || "An unknown error occurred during conversation.");
          setIsMicrophoneActive(false);
          setLoading(false);
          if (isApiKeyError(errEvent)) { // Pass the ErrorEvent directly to the checker
            setHasApiKey(false); // Reset API key status to re-prompt
          }
        },
        onMessage: handleLiveMessage,
        onClose: (event) => {
          console.debug("Conversation closed:", event);
          setIsMicrophoneActive(false);
          setLoading(false);
          // Only if there was an error, otherwise it's a normal closure
          if (event.code !== 1000 && !event.wasClean) {
            setError(`Conversation closed unexpectedly: ${event.reason || 'Unknown reason'}`);
          }
        },
        onAudioData: handleAudioData,
      });
    } catch (err: unknown) { // Catch as unknown to handle various error types gracefully
      console.error("Failed to start conversation:", err);
      let displayError = "Failed to establish conversation.";
      if (err instanceof Error) {
        displayError = err.message;
      } else if (err instanceof ErrorEvent) {
        // If an ErrorEvent somehow propagates here, extract its message
        displayError = err.error instanceof Error ? err.error.message : err.message;
      }
      setError(displayError);
      setLoading(false);
      setIsMicrophoneActive(false);
      if (isApiKeyError(err)) { // Pass the unknown error directly to the checker
        setHasApiKey(false); // Reset API key status to re-prompt
      }
    }
  }, [handleLiveMessage, handleAudioData]);

  const stopConversation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await disconnectLiveSession();
      setIsMicrophoneActive(false);
      setLoading(false);
      if (userTranscription.trim()) {
        setMessages((prev) => [
          ...prev,
          { id: `user-${messageIdCounter.current++}`, sender: MessageSender.USER, text: userTranscription.trim() },
        ]);
      }
      if (profXTranscription.trim()) {
        setMessages((prev) => [
          ...prev,
          { id: `profX-${messageIdCounter.current++}`, sender: MessageSender.PROFX, text: profXTranscription.trim() },
        ]);
      }
      setUserTranscription('');
      setProfXTranscription('');
      setProfXSpeaking(false);
      audioQueueRef.current = [];
      if (currentlyPlayingSourceRef.current) {
        currentlyPlayingSourceRef.current.stop();
        currentlyPlayingSourceRef.current = null;
      }
      nextStartTimeRef.current = 0;
      if (outputAudioContextRef.current) {
        outputAudioContextRef.current.close().catch(e => console.error("Error closing output audio context:", e));
        outputAudioContextRef.current = null;
      }
    } catch (err) {
      console.error("Failed to stop conversation:", err);
      setError("Failed to stop conversation gracefully.");
      setLoading(false);
    }
  }, [userTranscription, profXTranscription]);

  const toggleMicrophone = useCallback(() => {
    if (isMicrophoneActive) {
      stopConversation();
    } else {
      startConversation();
    }
  }, [isMicrophoneActive, startConversation, stopConversation]);

  const handleApiKeySelected = useCallback(() => {
    setHasApiKey(true);
    setError(null); // Clear any API key related errors
    // Optionally auto-start conversation or allow user to click mic
    // startConversation();
  }, []);

  return (
    <div className="relative flex flex-col items-center justify-between min-h-screen w-full max-w-4xl mx-auto p-4 md:p-6 lg:p-8">
      {!hasApiKey && <ApiKeyChecker onApiKeySelected={handleApiKeySelected} errorMessage={error} />}

      {hasApiKey && (
        <>
          <h1 className="text-3xl md:text-4xl font-extrabold text-emerald-800 text-center mb-6 drop-shadow-md">
            ProfX - Layer Farming Assistant
          </h1>

          <ConversationDisplay
            messages={messages}
            profXSpeaking={profXSpeaking || (isMicrophoneActive && profXTranscription.length > 0)}
          />

          <div className="w-full flex flex-col items-center justify-center p-4 bg-white bg-opacity-80 rounded-lg shadow-xl sticky bottom-4">
            {userTranscription && (
              <p className="text-gray-600 text-sm md:text-base mb-2 text-center italic max-w-full overflow-hidden text-ellipsis whitespace-nowrap">
                You: {userTranscription}
              </p>
            )}
            {profXTranscription && !profXSpeaking && (
              <p className="text-gray-600 text-sm md:text-base mb-2 text-center italic max-w-full overflow-hidden text-ellipsis whitespace-nowrap">
                ProfX: {profXTranscription}
              </p>
            )}

            {error && (
              <p className="text-red-600 text-center mb-2 text-sm md:text-base">
                Error: {error}
              </p>
            )}

            <MicButton
              isActive={isMicrophoneActive}
              onClick={toggleMicrophone}
              isLoading={loading}
              disabled={loading} // Disable button while loading (connecting/disconnecting)
            />
          </div>
        </>
      )}
    </div>
  );
};

export default App;