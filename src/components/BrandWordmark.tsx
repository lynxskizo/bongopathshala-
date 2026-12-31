import React from 'react';

interface Props {
  compact?: boolean;
  onClick?: () => void;
}

export const BrandWordmark: React.FC<Props> = ({ compact = false, onClick }) => {
  const content = (
    <span className="inline-flex items-center gap-2 leading-none text-left select-none whitespace-nowrap shrink-0">
      <img
        src="/pwa-192x192.png"
        alt="বঙ্গ পাঠশালা"
        width={compact ? 26 : 36}
        height={compact ? 26 : 36}
        className={`${compact ? 'w-[26px] h-[26px] rounded-[7px]' : 'w-9 h-9 rounded-[10px]'} object-cover shrink-0 shadow-sm ring-1 ring-black/10 dark:ring-white/15`}
        loading="eager"
        decoding="async"
      />
      <span className="inline-flex flex-col leading-none">
        <span
          className={`font-bn font-bold tracking-tight text-primary ${
            compact ? 'text-[1rem] sm:text-[1.125rem]' : 'text-[1.375rem]'
          }`}
          style={{ lineHeight: 1.15 }}
        >
          বঙ্গ পাঠশালা
        </span>
        {!compact && (
          <span
            className="font-en font-semibold text-muted tracking-[0.18em] mt-1"
            style={{ fontSize: '0.625rem', lineHeight: 1 }}
          >
            BONGO PATHSHALA
          </span>
        )}
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button onClick={onClick} className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-current rounded-md">
        {content}
      </button>
    );
  }
  return content;
};
