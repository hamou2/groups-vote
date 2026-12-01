import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, PARTICIPANT_TOKEN_KEY } from '@/lib/api';

const ParticipantContext = createContext(null);

function readToken() {
  try {
    return localStorage.getItem(PARTICIPANT_TOKEN_KEY) || '';
  } catch (error) {
    return '';
  }
}

function writeToken(token) {
  try {
    if (token) localStorage.setItem(PARTICIPANT_TOKEN_KEY, token);
    else localStorage.removeItem(PARTICIPANT_TOKEN_KEY);
  } catch (error) {
    /* storage unavailable */
  }
}

export function ParticipantProvider({ children }) {
  const [participant, setParticipant] = useState(null);
  const [loading, setLoading] = useState(true);

  const restore = useCallback(async () => {
    const token = readToken();
    if (!token) {
      setParticipant(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api.participant('restore', { token });
      if (data && data.participant) {
        setParticipant(data.participant);
      } else if (data && data.participant === null) {
        writeToken('');
        setParticipant(null);
      }
      /* on a transient failure keep the token and retry on the next load */
    } catch (error) {
      /* keep the stored token and retry on the next visit */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  const value = useMemo(
    () => ({
      participant,
      loading,
      token: readToken,
      setSession: (token, profile) => {
        writeToken(token);
        setParticipant(profile || null);
      },
      updateParticipant: (profile) => setParticipant(profile || null),
      signOut: () => {
        writeToken('');
        setParticipant(null);
      },
      refresh: restore,
    }),
    [participant, loading, restore]
  );

  return <ParticipantContext.Provider value={value}>{children}</ParticipantContext.Provider>;
}

export function useParticipant() {
  const context = useContext(ParticipantContext);
  if (!context) {
    return {
      participant: null,
      loading: false,
      token: readToken,
      setSession: () => {},
      updateParticipant: () => {},
      signOut: () => {},
      refresh: () => {},
    };
  }
  return context;
}