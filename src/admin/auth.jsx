import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

// Admins may sign in with a short username: "dealoxadmin" → "dealoxadmin@dealox.test".
// (.test is a reserved domain that can never receive e-mail, so no reset links leak.)
const USERNAME_DOMAIN = 'dealox.test';
const toLoginEmail = (value) => {
  const v = value.trim().toLowerCase();
  return v.includes('@') ? v : `${v}@${USERNAME_DOMAIN}`;
};

async function checkAdmin() {
  const { data, error } = await supabase.rpc('is_admin');
  if (error) return false;
  return data === true;
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, session: null, isAdmin: false });

  useEffect(() => {
    let mounted = true;
    const resolve = async (session) => {
      const isAdmin = session ? await checkAdmin() : false;
      if (mounted) setState({ loading: false, session, isAdmin });
    };
    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') {
        setState((s) => ({ ...s, session }));
        return;
      }
      // Defer to avoid calling Supabase inside the auth callback.
      setTimeout(() => resolve(session), 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(email), password });
    if (error) return { error: 'invalid' };
    const isAdmin = await checkAdmin();
    if (!isAdmin) {
      await supabase.auth.signOut();
      return { error: 'notAdmin' };
    }
    setState({ loading: false, session: data.session, isAdmin: true });
    return {};
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setState({ loading: false, session: null, isAdmin: false });
  }, []);

  return <AuthContext.Provider value={{ ...state, user: state.session?.user ?? null, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
