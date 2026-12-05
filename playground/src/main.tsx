import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import StreamingDemo from './StreamingDemo'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.search.includes('streaming') ? <StreamingDemo /> : <App />}
  </StrictMode>,
)
