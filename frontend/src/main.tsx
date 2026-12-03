import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initPwa } from './lib/pwa'

if (typeof window !== 'undefined' && !(window as unknown as { process?: unknown }).process) {
  (window as unknown as { process?: unknown }).process = { env: {} }
}

initPwa()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
