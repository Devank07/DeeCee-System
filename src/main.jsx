import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ErrorBoundary from './ErrorBoundary';
import './styles.css';
import { registerSW } from './pwa';
import { applyTextSize } from './textSize';
import { startScrollManager } from './scroll';
import { getLang } from './i18n';

applyTextSize();
startScrollManager();
document.documentElement.lang = getLang() === 'hi' ? 'hi' : 'en';

registerSW();

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);
