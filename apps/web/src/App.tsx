import { useState } from 'react';
import Dashboard from './components/Dashboard';
import LandingPage from './components/LandingPage';
import LoginPage, { type DemoAdmin } from './components/LoginPage';

export default function App() {
  const [admin, setAdmin] = useState<DemoAdmin | null>(null);
  const [showLogin, setShowLogin] = useState(false);

  if (!admin) {
    if (showLogin) {
      return (
        <LoginPage
          onSignIn={(signedInAdmin) => {
            setAdmin(signedInAdmin);
            setShowLogin(false);
          }}
        />
      );
    }

    return (
      <LandingPage
        onRegisterGadgets={() => setShowLogin(true)}
      />
    );
  }

  return (
    <Dashboard
      admin={admin}
      onSignOut={() => setAdmin(null)}
    />
  );
}
