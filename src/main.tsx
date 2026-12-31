import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

// Offline bundled Arabic calligraphy, Ruqaa, Naskh, Kufi & handwritten fonts
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import '@fontsource/amiri/latin-400.css';
import '@fontsource/amiri/latin-700.css';
import '@fontsource/aref-ruqaa/arabic-400.css';
import '@fontsource/aref-ruqaa/arabic-700.css';
import '@fontsource/aref-ruqaa/latin-400.css';
import '@fontsource/aref-ruqaa/latin-700.css';
import '@fontsource/reem-kufi/arabic-400.css';
import '@fontsource/reem-kufi/arabic-700.css';
import '@fontsource/reem-kufi/latin-400.css';
import '@fontsource/reem-kufi/latin-700.css';
import '@fontsource/marhey/arabic-400.css';
import '@fontsource/marhey/arabic-700.css';
import '@fontsource/marhey/latin-400.css';
import '@fontsource/marhey/latin-700.css';
import '@fontsource/scheherazade-new/arabic-400.css';
import '@fontsource/scheherazade-new/arabic-700.css';
import '@fontsource/scheherazade-new/latin-400.css';
import '@fontsource/scheherazade-new/latin-700.css';
import '@fontsource/lateef/arabic-400.css';
import '@fontsource/lateef/arabic-700.css';
import '@fontsource/lateef/latin-400.css';
import '@fontsource/lateef/latin-700.css';

// Offline bundled English gift, letter & human-handwriting fonts
import '@fontsource/caveat/latin-400.css';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/great-vibes/latin-400.css';
import '@fontsource/dancing-script/latin-400.css';
import '@fontsource/dancing-script/latin-700.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/indie-flower/latin-400.css';

import App from './App.tsx';
import './index.css';

// Register service worker for full offline capability and automatic updates
registerSW({
  immediate: true,
});

createRoot(document.getElementById('root')!).render(<App />);
