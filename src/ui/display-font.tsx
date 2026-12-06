import { createContext, useContext, type PropsWithChildren } from 'react';
import { useFonts } from 'expo-font';

const DisplayFont = createContext(false);
const fontSources = { PamaskoDisplay: require('../../assets/fonts/PamaskoDisplay.ttf') };

export function DisplayFontProvider({ children }: PropsWithChildren) {
  const [loaded] = useFonts(fontSources);
  return <DisplayFont.Provider value={loaded}>{children}</DisplayFont.Provider>;
}

export function useDisplayFont() {
  const loaded = useContext(DisplayFont);
  return loaded ? { fontFamily: 'PamaskoDisplay' } as const : { fontWeight: '800' } as const;
}
