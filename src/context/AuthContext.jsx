import { createContext, useContext, useEffect, useState } from 'react';
import {
  subscribeToAuth,
  subscribeToBootstrapStatus,
  subscribeToUserProfile,
} from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState({ initialized: true, loading: true });

  useEffect(() => {
    let unsubProfile = () => {};
    let unsubBootstrap = () => {};

    const unsubAuth = subscribeToAuth((firebaseUser) => {
      setUser(firebaseUser);
      unsubProfile();
      unsubBootstrap();

      if (!firebaseUser) {
        setProfile(null);
        setAuthLoading(false);
        setBootstrap({ initialized: true, loading: false });
        return;
      }

      setAuthLoading(true);
      unsubProfile = subscribeToUserProfile(
        firebaseUser.uid,
        (prof) => {
          setProfile(prof);
          setAuthLoading(false);
        },
        () => {
          setProfile(null);
          setAuthLoading(false);
        }
      );

      unsubBootstrap = subscribeToBootstrapStatus((status) => {
        setBootstrap(status);
      });
    });

    return () => {
      unsubAuth();
      unsubProfile();
      unsubBootstrap();
    };
  }, []);

  const role = profile?.role || 'viewer';
  const isAdmin = Boolean(user && role === 'admin');
  const isOperator = Boolean(user && (role === 'operator' || role === 'admin'));
  const needsFirstAdminBootstrap = Boolean(user && !bootstrap.loading && !bootstrap.initialized);

  const actor = user
    ? {
        uid: user.uid,
        email: user.email || '',
        displayName: profile?.displayName || user.displayName || user.email || 'User',
        role,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        isAdmin,
        isOperator,
        actor,
        authLoading,
        needsFirstAdminBootstrap,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
