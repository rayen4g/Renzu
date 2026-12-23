import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initRenzuRuntimeShield } from './lib/runtimeShield';

initRenzuRuntimeShield();

createRoot(document.getElementById('root')!).render(<App />);
