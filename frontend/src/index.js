import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { UIProvider } from './ui/UIContext';
import { WalletProvider } from './wallet/WalletContext';
import { ReliefDataProvider } from './data/ReliefData';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <UIProvider>
        <WalletProvider>
          <ReliefDataProvider>
            <App />
          </ReliefDataProvider>
        </WalletProvider>
      </UIProvider>
    </BrowserRouter>
  </React.StrictMode>
);
