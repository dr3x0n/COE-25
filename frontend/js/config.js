
const hostname = window.location.hostname;

const isLocal = ['localhost', '127.0.0.1'].includes(hostname);

// Local FastAPI backend
const LOCAL_API_URL = 'http://localhost:8000/api/v1';

// Production FastAPI backend.
// Badilisha URL hii baada ya kupata backend hosting URL.
const PRODUCTION_API_URL = 'https://coe-25.onrender.com/api/v1';

export const config = {
  apiBaseUrl: isLocal
    ? LOCAL_API_URL
    : PRODUCTION_API_URL,

  supabaseUrl: 'https://hweeigbcqjmfgjwwvzie.supabase.co',

  // Supabase public anon key
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3ZWVpZ2JjcWptZmdqd3d2emllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1NTA2MDgsImV4cCI6MjExNDEyNjYwOH0.SST6BlwMifuhiSyafW2b0Dgy8Qjx9alId6DHPwOh_Ig',

  allowPreview: true,

  previewHosts: [
    'localhost',
    '127.0.0.1'
  ],

  requestTimeoutMs: 15000,
};
