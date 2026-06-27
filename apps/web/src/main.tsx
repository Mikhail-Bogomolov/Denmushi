import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from '@/store/auth';
import { MeshProvider } from '@/store/mesh';
import App from '@/App';
import '@/styles/theme.css';
import '@/styles/components.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <MeshProvider>
        <App />
      </MeshProvider>
    </AuthProvider>
  </StrictMode>,
);
