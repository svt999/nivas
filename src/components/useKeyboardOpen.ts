import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

type ViewportLike = {
  height: number;
  addEventListener: (type: 'resize', listener: () => void) => void;
  removeEventListener: (type: 'resize', listener: () => void) => void;
};

/** True while a soft keyboard is open (native events; on mobile web the visual viewport shrinks). */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    const viewport = (globalThis as { visualViewport?: ViewportLike }).visualViewport;
    const windowHeight = (globalThis as { innerHeight?: number }).innerHeight;
    const onResize = () => {
      if (viewport && windowHeight) setOpen(viewport.height < windowHeight * 0.75);
    };
    viewport?.addEventListener('resize', onResize);
    return () => {
      show.remove();
      hide.remove();
      viewport?.removeEventListener('resize', onResize);
    };
  }, []);

  return open;
}
