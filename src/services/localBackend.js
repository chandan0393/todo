const TOKEN_KEY = "dayline.token";
const USER_KEY = "dayline.user";
const SERVER_URL_KEY = "dayline.server_url";
const SAVED_CREDENTIALS_KEY = "dayline.saved_credentials";

export function token() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user) {
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(USER_KEY);
  }
}

export function getSavedCredentials() {
  try {
    const raw = localStorage.getItem(SAVED_CREDENTIALS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCredentials({ email, password, displayName, remember = true }) {
  if (remember && email) {
    localStorage.setItem(
      SAVED_CREDENTIALS_KEY,
      JSON.stringify({
        email: email.trim(),
        password,
        displayName: (displayName || "").trim(),
        remember: true,
      })
    );
  } else {
    localStorage.removeItem(SAVED_CREDENTIALS_KEY);
  }
}

export function clearSavedCredentials() {
  localStorage.removeItem(SAVED_CREDENTIALS_KEY);
}

export function getServerUrl() {
  return localStorage.getItem(SERVER_URL_KEY) || import.meta.env.VITE_SERVER_URL || "";
}

export function setServerUrl(url) {
  if (url) {
    localStorage.setItem(SERVER_URL_KEY, url.trim().replace(/\/+$/, ""));
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
}

function getApiBase() {
  const custom = getServerUrl();
  return custom ? custom.replace(/\/+$/, "") : "";
}

function resolveMediaUrl(url) {
  if (!url || typeof url !== "string") return "";
  if (url.startsWith("/uploads/")) {
    const base = getApiBase();
    return base ? `${base}${url}` : url;
  }
  return url;
}

function normalizeMessage(msg) {
  if (!msg || typeof msg !== "object") return msg;
  if (!msg.mediaUrl) return msg;
  return { ...msg, mediaUrl: resolveMediaUrl(msg.mediaUrl) };
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  if (!(options.body instanceof FormData) && options.body && typeof options.body === "object") {
    headers["Content-Type"] = "application/json";
    options = { ...options, body: JSON.stringify(options.body) };
  }
  const fullUrl = `${getApiBase()}${path}`;
  let res;
  try {
    res = await fetch(fullUrl, { ...options, headers });
  } catch {
    throw new Error("Could not reach the chat server. Please try again in a moment.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback =
      res.status === 404 || res.status === 405
        ? "Chat server endpoint unavailable. Check the configured backend URL."
        : `Request failed (HTTP ${res.status})`;
    const err = new Error(data.error || fallback);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function createLocalBackend() {
  let authCb = () => {};
  let socket = null;

  async function hydrate() {
    const t = token();
    const cached = getCachedUser();

    if (!t) {
      setCachedUser(null);
      authCb(null);
      return;
    }

    // Immediately notify subscriber with cached profile so UI opens without delay
    if (cached) {
      authCb(cached);
    }

    try {
      const { user } = await request("/api/me");
      setCachedUser(user);
      authCb(user);
    } catch (err) {
      // ONLY clear token and user if server explicitly responded with 401 Unauthorized
      if (err.status === 401 || err.message === "Unauthorized") {
        localStorage.removeItem(TOKEN_KEY);
        setCachedUser(null);
        authCb(null);
      } else if (!cached) {
        authCb(null);
      }
      // If network is offline or server restarting, keep session and cached user intact!
    }
  }

  return {
    mode: "local",
    subscribeAuth(cb) {
      authCb = cb;
      hydrate();
      return () => {
        authCb = () => {};
      };
    },
    async register(payload) {
      const { token: t, user } = await request("/api/register", { method: "POST", body: payload });
      localStorage.setItem(TOKEN_KEY, t);
      setCachedUser(user);
      authCb(user);
      return user;
    },
    async login(payload) {
      const { token: t, user } = await request("/api/login", { method: "POST", body: payload });
      localStorage.setItem(TOKEN_KEY, t);
      setCachedUser(user);
      authCb(user);
      return user;
    },
    async logout() {
      localStorage.removeItem(TOKEN_KEY);
      setCachedUser(null);
      if (socket) socket.close();
      authCb(null);
    },
    async updateProfile(payload) {
      const { user } = await request("/api/me", { method: "PATCH", body: payload });
      setCachedUser(user);
      authCb(user);
      return user;
    },
    searchUsers: (q) => request(`/api/users/search?q=${encodeURIComponent(q)}`).then((d) => d.users),
    listContacts: () => request("/api/contacts").then((d) => d.contacts),
    addContact: (userId) =>
      request("/api/contacts", { method: "POST", body: { userId } }).then((d) => d.contact),
    listConversations: () => request("/api/conversations").then((d) => d.conversations),
    openConversation: (userId) =>
      request("/api/conversations", { method: "POST", body: { userId } }).then((d) => d.conversation),
    listMessages: (id) =>
      request(`/api/conversations/${id}/messages`).then((d) => (d.messages || []).map(normalizeMessage)),
    markRead: (id) => request(`/api/conversations/${id}/read`, { method: "POST" }),
    deleteMessage: (id, conversationId, mode = "everyone") => {
      if (socket?.readyState === WebSocket.OPEN && conversationId) {
        socket.send(JSON.stringify({ type: "delete", conversationId, messageId: id, mode }));
        return Promise.resolve({ ok: true, mode });
      }
      return request(`/api/messages/${id}?mode=${encodeURIComponent(mode)}`, {
        method: "DELETE",
        body: { mode },
      });
    },
    editMessage(conversationId, messageId, text) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "edit", conversationId, messageId, text }));
      } else {
        return request(`/api/messages/${messageId}`, { method: "PATCH", body: { text } });
      }
    },
    toggleReaction(conversationId, messageId, emoji) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "reaction", conversationId, messageId, emoji }));
      } else {
        return request(`/api/messages/${messageId}/react`, { method: "POST", body: { emoji } });
      }
    },
    async upload(file) {
      const body = new FormData();
      body.append("file", file);
      const data = await request("/api/upload", { method: "POST", body });
      return { ...data, url: resolveMediaUrl(data.url) };
    },
    connectRealtime({ onEvent }) {
      if (socket) socket.close();
      const base = getApiBase();
      let proto = location.protocol === "https:" ? "wss" : "ws";
      let host = location.host;
      if (base) {
        try {
          const u = new URL(base);
          proto = u.protocol === "https:" ? "wss" : "ws";
          host = u.host;
        } catch { }
      }
      socket = new WebSocket(`${proto}://${host}/ws?token=${encodeURIComponent(token())}`);
      socket.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed?.message) {
            parsed.message = normalizeMessage(parsed.message);
          }
          onEvent(parsed);
        } catch {
          /* ignore */
        }
      };
      return {
        send(payload) {
          if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
        },
        close() {
          socket?.close();
        },
      };
    },
  };
}
