import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { ApolloProvider } from '@apollo/client/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { NewVersionNotice } from './components/NewVersionNotice';
import { ToastProvider } from './components/Toast';
import { apolloClient } from './lib/apollo';
import { initLanguage } from './lib/language';

initLanguage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ApolloProvider client={apolloClient}>
      <ToastProvider notice={<NewVersionNotice />}>
        <App />
      </ToastProvider>
    </ApolloProvider>
  </StrictMode>,
);
