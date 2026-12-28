import React, { useEffect, useRef, useState } from 'react';

/**
 * A search box that keeps what is typed to itself and hands it over after a short pause, so a long list
 * is not filtered and redrawn on every letter.
 */
export function DelayedInput({ onSearch, delay = 250, ...props }: { onSearch: (value: string) => void; delay?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [value, setValue] = useState('');
  const send = useRef(onSearch);
  send.current = onSearch;
  useEffect(() => {
    const timer = window.setTimeout(() => send.current(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return <input {...props} value={value} onChange={(e) => setValue(e.target.value)} />;
}
