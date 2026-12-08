import React from 'react';

interface LogoMarkProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export const LogoMark: React.FC<LogoMarkProps> = ({ variant = 'dark', size = 'md' }) => {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 38 : 32;
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill={variant === 'light' ? '#1E3A8A' : '#1B3152'} />
        <path
          d="M11 22.5C11 18.3579 14.3579 15 18.5 15H25"
          stroke="#60A5FA"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M25 13.5C25 17.6421 21.6421 21 17.5 21H11"
          stroke="#C88A55"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="25" cy="15" r="2.2" fill="#93C5FD" />
        <circle cx="11" cy="21" r="2.2" fill="#E0A978" />
      </svg>
      <span
        className={`font-display font-bold tracking-tight ${textSize} ${
          variant === 'light' ? 'text-white' : 'text-[#132238] dark:text-white'
        }`}
      >
        Orkestr<span className={variant === 'light' ? 'text-[#E0A978]' : 'text-[#8B5A2B] dark:text-[#D49A6A]'}>IA</span>
      </span>
    </div>
  );
};
