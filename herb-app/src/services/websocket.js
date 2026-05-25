import { Platform } from 'react-native';

const WS_BASE =
  Platform.OS === 'android'
    ? 'ws://10.0.2.2:8765'
    : 'ws://localhost:8765';

export function createAlertWebSocket() {
  let ws = null;
  let reconnectTimer = null;
  let isConnected = false;
  let listeners = [];

  const notify = (event) => {
    listeners.forEach((fn) => {
      try {
        fn(event);
      } catch (e) {
        console.error('WS listener error:', e);
      }
    });
  };

  const connect = () => {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) {
      return;
    }

    try {
      ws = new WebSocket(WS_BASE);

      ws.onopen = () => {
        isConnected = true;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        ws.send(
          JSON.stringify({
            type: 'register',
            client_type: 'mobile',
          })
        );
        notify({ type: 'connected' });
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          notify(data);
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      ws.onerror = (error) => {
        console.error('WS error:', error);
        notify({ type: 'error', error });
      };

      ws.onclose = () => {
        isConnected = false;
        notify({ type: 'disconnected' });
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 3000);
        }
      };
    } catch (e) {
      console.error('WS connect error:', e);
      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, 3000);
      }
    }
  };

  const disconnect = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch (e) {
        console.error('WS close error:', e);
      }
      ws = null;
    }
    isConnected = false;
  };

  const on = (fn) => {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((l) => l !== fn);
    };
  };

  const getState = () => ({
    connected: isConnected,
  });

  return {
    connect,
    disconnect,
    on,
    getState,
  };
}

export default { createAlertWebSocket };
