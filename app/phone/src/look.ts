// The colours of web/console/DESIGN.md. Red says that something is wrong or waits for you, and it fills the one main button.
import { useColorScheme } from 'react-native';

const light = { red: '#b3122b', alarm: '#b3122b', sheet: '#ffffff', ink: '#1c2326', soft: '#525e66', line: '#dde3e6', edge: '#7d8a91' };
const dark: typeof light = { red: '#c4203a', alarm: '#ff8593', sheet: '#12171a', ink: '#edf1f3', soft: '#acb8be', line: '#2e383d', edge: '#76858d' };

export type Colour = keyof typeof light;
export const useColours = () => (useColorScheme() === 'dark' ? dark : light);
