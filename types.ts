
export enum MessageSender {
  USER = 'user',
  PROFX = 'profX',
}

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  text: string;
}

// Define the AIStudio interface first to avoid circular type dependency
export interface AIStudio {
  hasSelectedApiKey: () => Promise<boolean>;
  openSelectKey: () => Promise<void>;
}

// Declare global window property here, using the defined AIStudio interface.
// This is the single, authoritative declaration for `window.aistudio`.
declare global {
  interface Window {
    aistudio?: AIStudio;
  }
}

// Create a type alias for AIStudio that points to the globally declared type.
// This allows other modules to import `AIStudio` for type checking,
// referencing the exact type that augments `window`.
export type { AIStudio };
