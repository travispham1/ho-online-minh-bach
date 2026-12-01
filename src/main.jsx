import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/playfair-display';
import './styles.css';
import App from './App.jsx';
import SharedRoom from './SharedRoom.jsx';

const query = new URLSearchParams(location.search);
const shared = query.has('so') || query.has('chung');

createRoot(document.getElementById('root')).render(shared ? <SharedRoom /> : <App />);
