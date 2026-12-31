
const hostname = window.location.hostname;

const isLocal = [
  'localhost',
  '127.0.0.1'
].includes(hostname);

const LOCAL_API_URL =
  'http://localhost:8000/api/v1';

const PRODUCTION_API_URL =
  'https://coe-25.onrender.com/api/v1';

export const config = {
  apiBaseUrl: isLocal
    ? LOCAL_API_URL
    : PRODUCTION_API_URL,

  supabaseUrl:
    'https://hweeigbcqjmfgjwwvzie.supabase.co',

  // Public Supabase anon/publishable key.
  // Never put the service_role key in frontend code.
  supabaseAnonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXAiLCJyZWYiOiJod2VlaWd iYmNxam1mZ2p3d3Z6aWUiLCJyb2xlIjoiYW5vbiJ9',

  allowPreview: isLocal,

  previewHosts: [
    'localhost',
    '127.0.0.1'
  ],

  requestTimeoutMs: 15000
};
