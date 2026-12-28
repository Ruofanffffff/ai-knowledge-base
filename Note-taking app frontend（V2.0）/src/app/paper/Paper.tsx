import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Search, X } from 'lucide-react';
import { useTheme } from '../components/context/ThemeContext';
import './paper.css';

export function Paper({
  screen,
  children,
}: {
  screen: 'lib' | 'chain' | 'topic';
  children: ReactNode;
}) {
  const { isDark } = useTheme();
  return <main className={'paperUI screen-' + screen + (isDark ? ' night' : '')}>{children}</main>;
}
export function SearchField({
  value,
  change,
  label,
  autoFocus = false,
}: {
  value: string;
  change: (value: string) => void;
  label: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="search">
      <Search size={18} />
      <input
        aria-label={label}
        placeholder={label}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => change(e.target.value)}
        enterKeyHint="search"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {value && (
        <button type="button" aria-label="清空搜索" onClick={() => change('')}>
          <X size={18} />
        </button>
      )}
    </div>
  );
}
// Restore the same card or grid on Back. Keep search text in memory only.
const positions = new Map<string, unknown>();
export function usePosition<T>(name: string, initial: T) {
  const { key } = useLocation();
  const id = name + ':' + key;
  const position = useRef((positions.get(id) as T | undefined) ?? initial);
  useLayoutEffect(() => {
    positions.set(id, position.current);
    if (positions.size > 16) positions.delete(positions.keys().next().value!);
  }, [id]);
  return (patch?: Partial<T>) => {
    if (patch) Object.assign(position.current as object, patch);
    return position.current;
  };
}
