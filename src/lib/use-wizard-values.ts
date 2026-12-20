'use client';

import { useEffect, useState } from 'react';
import { readWizardStorage, writeWizardStorage } from './wizard-storage';

// Read before writing: an initial render with blank inputs must not erase a saved step.
export function useWizardValues<T>(key: string, initial: T, restore?: (stored: T) => T) {
  const [values, setValues] = useState(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const stored = readWizardStorage(key, initial);
    setValues(restore ? restore(stored) : stored);
    setLoaded(true);
  }, [key, initial, restore]);

  useEffect(() => {
    if (loaded) writeWizardStorage(key, values);
  }, [key, loaded, values]);

  return [values, setValues] as const;
}
