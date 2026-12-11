import React from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme } from '@mantine/core';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/spotlight/styles.css';
import './styles.css';
import App from './App.jsx';

const theme = createTheme({
  primaryColor: 'pulse',
  primaryShade: { light: 7, dark: 7 },
  colors: { pulse: ['#e6f8ef', '#c6efd9', '#94e2bb', '#5fd39b', '#36c382', '#1fb06f', '#12995f', '#0d8a51', '#0a7344', '#075c37'] },
  fontFamily: "'Geist Variable', system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontFamilyMonospace: "'Geist Mono Variable', ui-monospace, Menlo, monospace",
  defaultRadius: 'md',
});

createRoot(document.getElementById('root')).render(
  <MantineProvider theme={theme} defaultColorScheme="light">
    <App />
  </MantineProvider>,
);
