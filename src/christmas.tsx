// Entry for bsbarmy.com/christmas/2026 (christmas.html). Small on purpose: no map, no lights, no Supabase client.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChristmasPage } from './components/ChristmasPage';
import { startAnalytics } from './lib/analytics';
import { xmasPhase } from './lib/christmas';
import './styles.css';

startAnalytics();
// The pre-rendered HTML is the sealed Mailbag (what search engines see). The visitor's own date decides what to show.
createRoot(document.getElementById('root')!).render(<StrictMode><ChristmasPage phase={xmasPhase()} /></StrictMode>);
