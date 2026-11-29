import React, { useState } from 'react';
import { useWallet } from './wallet/WalletContext';
import './App.css';

function App() {
  const { account, connectWallet, balance, isAdmin, donate } = useWallet();
  const [status, setStatus] = useState("");

  const handleDonate = async () => {
    try {
      setStatus("⏳ Waiting for MetaMask confirmation...");
      await donate("1"); // Donate 1 ETH
      setStatus("✅ Donation Successful!");
    } catch (error) {
      setStatus(error.message);
    }
  };

  return (
    <div style={{ textAlign: 'center', marginTop: '50px', fontFamily: 'Arial' }}>
      <h1>Transparent Relief DAO</h1>
      
      {!account ? (
        <button 
          onClick={connectWallet}
          style={{ padding: '10px 20px', fontSize: '18px', cursor: 'pointer', backgroundColor: '#f6851b', color: 'white', border: 'none', borderRadius: '5px' }}
        >
          Connect MetaMask Wallet
        </button>
      ) : (
        <div style={{ backgroundColor: '#f4f4f4', padding: '20px', borderRadius: '10px', display: 'inline-block', color: 'black', textAlign: 'left' }}>
          <p><strong>✅ Wallet:</strong> {account}</p>
          <p><strong>💰 Contract Balance:</strong> {balance} ETH</p>
          <p><strong>👑 Is Admin:</strong> {isAdmin ? "Yes" : "No"}</p>
          
          <hr style={{ margin: '20px 0' }}/>
          
          <button 
            onClick={handleDonate}
            style={{ padding: '10px 20px', fontSize: '16px', cursor: 'pointer', backgroundColor: '#28a745', color: 'white', border: 'none', borderRadius: '5px' }}
          >
            Donate 1 ETH
          </button>
          
          {status && <p style={{ marginTop: '10px', fontWeight: 'bold' }}>{status}</p>}
        </div>
      )}
    </div>
  );
}

export default App;