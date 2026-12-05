import '@fontsource-variable/albert-sans';
import '@fontsource-variable/noto-sans-tc';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/workspace.css';
import './styles/maintenance.css';

createRoot(document.getElementById('root')!).render(<App />);
