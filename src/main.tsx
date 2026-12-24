import { createRoot } from 'react-dom/client'
import { App } from './App'
import icon from './assets/lumenar-icon.svg'
import './styles.css'

// Set here so the exported page stays one file.
document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml', href: icon }))

createRoot(document.getElementById('app')!).render(<App />)
