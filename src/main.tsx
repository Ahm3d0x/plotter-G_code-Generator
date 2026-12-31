import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

// Offline bundled Arabic thin, Naskh, Ruqaa, Nastaliq, Kufi & modern fonts
import '@fontsource/tajawal/arabic-300.css';
import '@fontsource/tajawal/arabic-400.css';
import '@fontsource/tajawal/arabic-700.css';
import '@fontsource/tajawal/latin-300.css';
import '@fontsource/tajawal/latin-400.css';
import '@fontsource/noto-naskh-arabic/arabic-400.css';
import '@fontsource/noto-naskh-arabic/arabic-700.css';
import '@fontsource/noto-naskh-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-300.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import '@fontsource/ibm-plex-sans-arabic/latin-300.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/harmattan/arabic-400.css';
import '@fontsource/harmattan/arabic-700.css';
import '@fontsource/harmattan/latin-400.css';
import '@fontsource/alexandria/arabic-300.css';
import '@fontsource/alexandria/arabic-400.css';
import '@fontsource/alexandria/arabic-700.css';
import '@fontsource/alexandria/latin-300.css';
import '@fontsource/cairo/arabic-300.css';
import '@fontsource/cairo/arabic-400.css';
import '@fontsource/cairo/arabic-700.css';
import '@fontsource/cairo/latin-300.css';
import '@fontsource/cairo/latin-400.css';
import '@fontsource/gulzar/arabic-400.css';
import '@fontsource/gulzar/latin-400.css';
import '@fontsource/el-messiri/arabic-400.css';
import '@fontsource/el-messiri/arabic-700.css';
import '@fontsource/el-messiri/latin-400.css';
import '@fontsource/rakkas/arabic-400.css';
import '@fontsource/rakkas/latin-400.css';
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

// Offline bundled English handwriting, calligraphy, serif & monospace fonts
import '@fontsource/kalam/latin-300.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-700.css';
import '@fontsource/shadows-into-light/latin-400.css';
import '@fontsource/architects-daughter/latin-400.css';
import '@fontsource/homemade-apple/latin-400.css';
import '@fontsource/sacramento/latin-400.css';
import '@fontsource/allura/latin-400.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/jetbrains-mono/latin-300.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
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
