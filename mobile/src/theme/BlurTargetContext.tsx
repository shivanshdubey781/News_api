import React, {
  createContext,
  useContext,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import type { View } from 'react-native';

type BlurTargetRef = RefObject<ComponentRef<typeof View> | null> | undefined;

const BlurTargetContext = createContext<BlurTargetRef>(undefined);

/**
 * Provides a shared ref for a screen's AmbientBackground BlurTargetView so sibling
 * BlurViews on the same screen can blur it without nesting inside their own target.
 */
export function BlurTargetProvider({ children }: { children: React.ReactNode }) {
  const targetRef = useRef<ComponentRef<typeof View> | null>(null);
  return (
    <BlurTargetContext.Provider value={targetRef}>
      {children}
    </BlurTargetContext.Provider>
  );
}

export function useBlurTarget(): BlurTargetRef {
  return useContext(BlurTargetContext);
}
