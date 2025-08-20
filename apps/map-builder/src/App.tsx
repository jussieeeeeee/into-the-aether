import React, { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Canvas from './components/Canvas';
import './AuthGate.css';


const AuthGate: React.FC = () => {
  const { user, signIn, signUp, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');

  if (!user) {
         return (
             <div className="login-container">
               <div className="login-card">
                 <h2>Log in or Register</h2>
                 <input
                   type="email"
                   placeholder="Email"
                   value={email}
                   onChange={e => setEmail(e.target.value)}
                />
                 <input
                   type="password"
                   placeholder="Password"
                   value={pw}
                   onChange={e => setPw(e.target.value)}
                 />
                 <div className="buttons">
                   <button onClick={() => signIn(email, pw)}>Log In</button>
                   <button onClick={() => signUp(email, pw)}>Register</button>
                 </div>
               </div>
             </div>
           );
  }

  return (
    <>
      <button style={{ position: 'absolute', top: 10, right: 10 }} onClick={signOut}>
        Sign Out
      </button>
      <Canvas />
    </>
  );
};

const App: React.FC = () => (
  <AuthProvider>
    <AuthGate />
  </AuthProvider>
);

export default App;