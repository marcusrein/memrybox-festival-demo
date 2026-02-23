import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import GiftApp from './GiftApp'
import './index.css'
import './styles/gift-tokens.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GiftApp />
  </StrictMode>,
)
