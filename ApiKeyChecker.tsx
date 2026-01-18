
import React, { useEffect, useState } from 'react';
import { getApiKeyFromEnvironment } from '../services/geminiLiveService'; // Changed import
import { AIStudio } from '../types'; // Import AIStudio interface

interface ApiKeyCheckerProps {
  onApiKeySelected: () => void;
  errorMessage: string | null;
}

const ApiKeyChecker: React.FC<ApiKeyCheckerProps> = ({ onApiKeySelected, errorMessage }) => {
  const [hasApiKeyConfigured, setHasApiKeyConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [localErrorMessage, setLocalErrorMessage] = useState<string | null>(null);

  const checkAndSetApiKeyStatus = async () => {
    setLoading(true);
    setLocalErrorMessage(null); // Clear previous errors

    try {
      let keyIsAvailable = false;
      const envApiKey = getApiKeyFromEnvironment();

      if (window.aistudio && window.aistudio.hasSelectedApiKey) {
        // AI Studio environment: Check if a key is selected via AI Studio's mechanism
        const aiStudioKeySelected = await window.aistudio.hasSelectedApiKey();
        if (aiStudioKeySelected && envApiKey) {
          // Key is selected in AI Studio AND it's available via process.env.API_KEY
          keyIsAvailable = true;
          console.debug("API key confirmed by AI Studio and available via process.env.");
        } else if (aiStudioKeySelected && !envApiKey) {
          // This case should ideally not happen if AI Studio injects the key into process.env.
          // Handle as an internal inconsistency for now.
          console.error("AI Studio claims key selected, but process.env.API_KEY is not available.");
          setLocalErrorMessage("AI Studio key selected, but failed to load. Please try again.");
          keyIsAvailable = false;
        } else {
          // AI Studio is available, but no key selected, requires user action
          console.warn("AI Studio is available but no API key has been selected.");
          keyIsAvailable = false;
        }
      } else {
        // Non-AI Studio environment: Rely solely on process.env.API_KEY
        if (envApiKey) {
          keyIsAvailable = true;
          console.debug("API key found via process.env.API_KEY.");
        } else {
          console.error("API key not found in process.env.API_KEY. External configuration required.");
          setLocalErrorMessage("API Key not found. Please set `API_KEY` environment variable in your hosting provider or `.env` file for local development.");
          keyIsAvailable = false;
        }
      }
      setHasApiKeyConfigured(keyIsAvailable);
      if (keyIsAvailable) {
        onApiKeySelected();
      }
    } catch (error) {
      console.error("Error checking API key status:", error);
      setHasApiKeyConfigured(false);
      setLocalErrorMessage(`An error occurred: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAndSetApiKeyStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount

  useEffect(() => {
    // When `errorMessage` updates from App.tsx, check if it's an API key error
    if (errorMessage && (errorMessage.includes("Requested entity was not found.") || errorMessage.includes("API Key is missing"))) {
      console.error("API call failed due to key issue, prompting for API key selection/entry again.");
      setHasApiKeyConfigured(false);
      setLoading(false);
      setLocalErrorMessage("Your API key appears to be invalid or incorrectly configured. Please try selecting/setting it again.");
      // No manual key to clear anymore as it's not supported
    } else if (errorMessage) {
      setLocalErrorMessage(errorMessage);
    }
  }, [errorMessage]);

  const handleSelectApiKeyViaAIStudio = async () => {
    setLoading(true);
    setLocalErrorMessage(null);
    try {
      if (window.aistudio && window.aistudio.openSelectKey) {
        await window.aistudio.openSelectKey();
        // Assume success and proceed to app, as per guidelines.
        // Re-check the key status to confirm process.env.API_KEY is now populated.
        await checkAndSetApiKeyStatus();
      } else {
        setLocalErrorMessage("AI Studio key selection tool not available.");
        setHasApiKeyConfigured(false);
      }
    } catch (error) {
      console.error("Error opening AI Studio API key selection:", error);
      setLocalErrorMessage(`Failed to open API key selection: ${(error as Error).message}. Please ensure your environment is set up correctly.`);
      setHasApiKeyConfigured(false);
    } finally {
      setLoading(false);
    }
  };

  if (loading || hasApiKeyConfigured === null) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-white bg-opacity-90 rounded-lg shadow-xl text-gray-700 max-w-lg mx-auto text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-500 border-t-transparent mb-4"></div>
        <p className="text-lg">Checking API Key status...</p>
      </div>
    );
  }

  if (!hasApiKeyConfigured) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-white bg-opacity-90 rounded-lg shadow-xl text-gray-700 max-w-lg mx-auto text-center">
        <h2 className="text-2xl font-bold mb-4 text-red-600">API Key Required</h2>
        <p className="text-md mb-4">
          To use ProfX, please ensure a valid API key from a paid GCP project is configured.
        </p>
        {(localErrorMessage || errorMessage) && (
          <p className="text-red-500 mb-4 text-sm font-medium">Error: {localErrorMessage || errorMessage}</p>
        )}

        {window.aistudio ? (
          <button
            onClick={handleSelectApiKeyViaAIStudio}
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-lg shadow-md transition-colors duration-300 focus:outline-none focus:ring-4 focus:ring-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Processing...' : 'Select API Key'}
          </button>
        ) : (
          <p className="text-md mb-4 text-gray-700">
            Please ensure the `API_KEY` environment variable is set. Refer to your hosting provider's documentation or use a `.env` file for local development.
          </p>
        )}

        <p className="text-sm mt-4 text-gray-500">
          Learn more about billing:{" "}
          <a
            href="https://ai.google.dev/gemini-api/docs/billing"
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-600 hover:underline"
          >
            ai.google.dev/gemini-api/docs/billing
          </a>
        </p>
      </div>
    );
  }

  return null; // API Key is selected, render nothing from this component
};

export default ApiKeyChecker;