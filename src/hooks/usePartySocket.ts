import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, ReactionPayload, RoomSnapshot, ServerMessage } from '../shared/types';

function getOrCreateSessionToken(): string {
  const key = 'mecano_party_session';
  let token = sessionStorage.getItem(key);
  if (!token) {
    token = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(key, token);
  }
  return token;
}

export function usePartySocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionTokenRef = useRef<string>(getOrCreateSessionToken());

  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionPayload[]>([]);

  const clearError = useCallback(() => setError(null), []);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnected(true);
        const savedRoom = sessionStorage.getItem('mecano_party_room');
        if (savedRoom) {
          ws.send(
            JSON.stringify({
              type: 'room:reconnect',
              code: savedRoom,
              sessionToken: sessionTokenRef.current,
            } satisfies ClientMessage)
          );
        }
      };

      ws.onmessage = (event) => {
        let data: ServerMessage;
        try {
          data = JSON.parse(event.data) as ServerMessage;
        } catch {
          return;
        }

        if (data.type === 'room:state') {
          sessionStorage.setItem('mecano_party_room', data.snapshot.code);
          setSnapshot(data.snapshot);
          setYouId(data.youId);
          setError(null);
        } else if (data.type === 'room:error') {
          setError(data.message);
        } else if (data.type === 'room:left') {
          sessionStorage.removeItem('mecano_party_room');
          setSnapshot(null);
          setYouId(null);
        } else if (data.type === 'room:reaction') {
          setReactions((prev) => [...prev.slice(-10), data.reaction]);
          setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== data.reaction.id));
          }, 2300);
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connect, 1400);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  return {
    connected,
    snapshot,
    youId,
    error,
    reactions,
    sessionToken: sessionTokenRef.current,
    clearError,
    send,
  };
}
