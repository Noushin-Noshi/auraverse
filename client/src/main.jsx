import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

// apply the saved colour theme before the first paint (no flash)
document.documentElement.setAttribute('data-theme', localStorage.theme || 'rose');

createRoot(document.getElementById('root')).render(<App />);