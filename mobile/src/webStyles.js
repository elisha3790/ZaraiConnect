/* Web only: theme the browser surfaces React Native does not style (selection, focus ring, scrollbars, page background). */
import { Platform } from 'react-native';
import { colors } from './theme';

if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('zc-web-styles')) {
  const el = document.createElement('style');
  el.id = 'zc-web-styles';
  el.textContent = `
    html, body { background: ${colors.paper}; }
    ::selection { background: ${colors.wheat}; color: ${colors.ink}; }
    :focus-visible { outline: 2px solid ${colors.kashi}; outline-offset: 2px; border-radius: 6px; }
    * { scrollbar-width: thin; scrollbar-color: ${colors.rule} transparent; }
    *::-webkit-scrollbar { width: 10px; height: 10px; }
    *::-webkit-scrollbar-thumb { background: ${colors.rule}; border-radius: 6px; border: 2px solid ${colors.paper}; }
    input, textarea { caret-color: ${colors.field}; }
    @media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
  `;
  document.head.appendChild(el);
}
