// Imported FIRST by prerender.tsx, before the app code reads its flags (ES modules evaluate in import order).
// `vite build` reads .env, .env.local, .env.[mode], .env.[mode].local; tsx does not. Load the same public VITE_* values
// here so the prerendered HTML is built with the same flags the browser bundle hydrates with. Variables already set
// in the environment (Vercel build env) win, exactly as in Vite. Only the VITE_ prefix is ever loaded.
import { loadEnv } from 'vite';
const mode = process.env.PRERENDER_MODE || 'production';
for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), 'VITE_')))
  if (process.env[key] === undefined) process.env[key] = value;
