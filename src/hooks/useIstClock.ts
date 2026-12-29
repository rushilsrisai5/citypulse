import { useEffect, useState } from 'react';
import { formatIstDateTime } from '../utils/formatters';

export function useIstClock(): string {
  const [formattedNow, setFormattedNow] = useState<string>(() =>
    formatIstDateTime(new Date()),
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setFormattedNow(formatIstDateTime(new Date()));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  return formattedNow;
}
