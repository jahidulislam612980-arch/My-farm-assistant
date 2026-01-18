import React, { useRef, useEffect } from 'react';
import { ChatMessage, MessageSender } from '../types';

interface ConversationDisplayProps {
  messages: ChatMessage[];
  profXSpeaking: boolean;
}

const ConversationDisplay: React.FC<ConversationDisplayProps> = ({ messages, profXSpeaking }) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  return (
    <div className="flex flex-col flex-grow bg-white bg-opacity-80 rounded-lg shadow-lg p-4 mb-4 overflow-y-auto max-h-[calc(100vh-180px)] md:max-h-[calc(100vh-220px)] w-full">
      <div className="flex items-center justify-center p-2 text-lg font-semibold text-gray-700">
        <img
          src="https://picsum.photos/40/40"
          alt="ProfX Avatar"
          className="rounded-full mr-2 shadow-sm"
        />
        ProfX - Your Poultry Expert
      </div>
      <hr className="my-2 border-gray-300" />
      {messages.length === 0 && (
        <div className="flex flex-col items-center justify-center flex-grow text-gray-500 text-center p-4">
          <p className="text-xl mb-2">👋 Welcome, farmer!</p>
          <p className="text-md">I'm ProfX, ready to help you with your layer farm.</p>
          <p className="text-md">Tap the mic to start our conversation.</p>
          <p className="text-sm mt-2">(আমি বাংলা এবং ইংরেজিতে কথা বলতে পারি)</p>
        </div>
      )}
      {messages.map((message) => (
        <div
          key={message.id}
          className={`flex mb-3 ${message.sender === MessageSender.USER ? 'justify-end' : 'justify-start'}`}
        >
          <div
            className={`max-w-[70%] md:max-w-[60%] lg:max-w-[50%] p-3 rounded-lg shadow-md text-sm md:text-base leading-relaxed ${
              message.sender === MessageSender.USER
                ? 'bg-emerald-600 text-white rounded-br-none'
                : 'bg-gray-200 text-gray-800 rounded-bl-none'
            }`}
          >
            {message.text}
          </div>
        </div>
      ))}
      {profXSpeaking && (
        <div className="flex justify-start mb-3">
          <div className="max-w-[70%] p-3 rounded-lg shadow-md bg-gray-200 text-gray-800 rounded-bl-none">
            <span className="animate-pulse text-xl">...</span>
          </div>
        </div>
      )}
      <div ref={messagesEndRef} />
    </div>
  );
};

export default ConversationDisplay;
