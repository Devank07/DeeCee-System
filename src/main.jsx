import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ErrorBoundary from './ErrorBoundary';
import './styles.css';
import { registerSW } from './pwa';
import { applyTextSize } from './textSize';
import { getLang } from './i18n';

applyTextSize();
document.documentElement.lang = getLang() === 'hi' ? 'hi' : 'en';

registerSW();

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
