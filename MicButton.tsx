import React from 'react';

interface MicButtonProps {
  isActive: boolean;
  onClick: () => void;
  isLoading: boolean;
  disabled?: boolean;
}

const MicButton: React.FC<MicButtonProps> = ({ isActive, onClick, isLoading, disabled }) => {
  return (
    <button
      onClick={onClick}
      disabled={isLoading || disabled}
      className={`relative w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center transition-all duration-300 ease-in-out shadow-xl focus:outline-none focus:ring-4 ${
        isActive
          ? 'bg-red-500 hover:bg-red-600 focus:ring-red-300'
          : 'bg-emerald-500 hover:bg-emerald-600 focus:ring-emerald-300'
      } ${
        (isLoading || disabled) ? 'opacity-50 cursor-not-allowed' : ''
      }`}
    >
      {isLoading ? (
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-white border-t-emerald-400"></div>
      ) : (
        <>
          {isActive && (
            <span className="absolute inset-0 bg-red-500 opacity-50 rounded-full animate-ping"></span>
          )}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`h-12 w-12 md:h-14 md:w-14 text-white relative z-10 ${isActive ? 'fill-current' : 'fill-current'}`}
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            {isActive ? (
              <path
                fillRule="evenodd"
                d="M6.75 5.25a.75.75 0 01.75-.75H9a.75.75 0 01.75.75v3.5a.75.75 0 01-.75.75H7.5a.75.75 0 01-.75-.75v-3.5zm2.25 10.5a.75.75 0 01.75-.75H12a.75.75 0 01.75.75v3.5a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v-3.5zm6.75-10.5a.75.75 0 01.75-.75H16.5a.75.75 0 01.75.75v3.5a.75.75 0 01-.75.75h-1.5a.75.75 0 01-.75-.75v-3.5z"
                clipRule="evenodd"
              />
            ) : (
              <path
                fillRule="evenodd"
                d="M7.879 4.316A3.001 3.001 0 005 7.001v3.315c0 1.18-.321 2.306-.921 3.303A16.035 16.035 0 004.5 17.5c0 .385.118.749.317 1.057A2.997 2.997 0 007.001 20c.386 0 .749-.118 1.057-.317A2.997 2.997 0 009.5 17.5a2.997 2.997 0 00-1.057-2.152c-.199-.308-.317-.672-.317-1.057V7.001c0-.687-.222-1.332-.628-1.843A3.001 3.001 0 007.88 4.316zm5.121 0c.613.511 1.002 1.226 1.002 2.019v3.315c0 1.18.321 2.306.921 3.303a16.035 16.035 0 01.579 3.165c0 .385-.118.749-.317 1.057a2.997 2.997 0 01-2.152 1.057c-.386 0-.749-.118-1.057-.317a2.997 2.997 0 01-1.057-2.152c0-.385.118-.749.317-1.057V7.001c0-.687.222-1.332.628-1.843a3.001 3.001 0 01.88-.685z"
                clipRule="evenodd"
              />
            )}
          </svg>
        </>
      )}
    </button>
  );
};

export default MicButton;