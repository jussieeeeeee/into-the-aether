import type { Session, User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import React, { createContext, useState, useEffect, useContext } from 'react';
import { supabase } from '../lib/supabaseClient';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  subscription: boolean | null;
  signUp: (email: string, pw: string) => Promise<void>;
  signIn: (email: string, pw: string) => Promise<void>;
  signOut: () => Promise<void>;
}





const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [subscription, setSubscription] = useState<boolean | null>(null);

  useEffect(() => {
    // fetch current session on mount
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          supabase
            .from('users')
            .upsert(
              [
                {
                  id: session.user.id,
                  email: session.user.email,
                },
              ],
              { onConflict: 'id', ignoreDuplicates: true }
            )
            .then(({ error }) => {
              if (error) console.error('Error seeding users on initial session:', error);
            });
        }
      } catch (err) {
        console.warn('No existing auth session:', err);
        setSession(null);
        setUser(null);
      }
    })();
    // subscribe to auth changes
    const {
      data: { subscription: authListener },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      // --- Seed public.users table on SIGNED_IN ---
      if (event === 'SIGNED_IN' && session?.user) {
        supabase
          .from('users')
          .upsert(
            [
              {
                id: session.user.id,
                email: session.user.email,
              },
            ],
            { onConflict: 'id', ignoreDuplicates: true }
          )
          .then(({ error }) => {
            if (error) console.error('Error seeding users table:', error);
          });
      }
    });
    return () => {
      authListener.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user) {
      supabase
      .from('users')
      .select('is_subscribed')
      .eq('id', user.id)
      .maybeSingle()
        .then(({ data, error }) => {
          if (error) {
            console.error('Error fetching subscription:', error);
            setSubscription(false);
          } else {
            setSubscription(data?.is_subscribed ?? false);

          }
        });
    }
  }, [user]);

  const signUp = async (email: string, password: string): Promise<void> => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { is_subscribed: false }
      }
    });
    if (error) {
      console.error('Auth signUp error:', error);
      throw error;
    }
    alert('Please confirm your e-mail address');
    // No need to manually insert into users table here; handled on sign-in.
  };

  const signIn = async (email: string, password: string): Promise<void> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async (): Promise<void> => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.warn('Auth signOut error (ignored):', error);
      }
    } catch (err) {
      console.warn('Error during signOut (ignored):', err);
    } finally {
      // Force-clear client state
      setSession(null);
      setUser(null);
      setSubscription(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, subscription, signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
};