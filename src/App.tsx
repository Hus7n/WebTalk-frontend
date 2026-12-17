import { useEffect, useState } from 'react';
import { ChatRoom } from './components/ChatRoom';
import { RoomLobby } from './components/RoomLobby';

const USER_ID_KEY = 'webtalk_user_id';
const DISPLAY_NAME_KEY = 'webtalk_display_name';
const RECENT_ROOMS_KEY = 'webtalk_recent_rooms';

function getOrCreateUserId(): string {
  try {
    const existing = localStorage.getItem(USER_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `user-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(USER_ID_KEY, generated);
    return generated;
  } catch {
    return `user-${Date.now()}`;
  }
}

function loadRecentRooms(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string').slice(0, 3);
    }
    return [];
  } catch {
    return [];
  }
}

function normalizeRoomId(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export default function App() {
  const [userId] = useState<string>(() => getOrCreateUserId());
  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem(DISPLAY_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [recentRooms, setRecentRooms] = useState<string[]>(() => loadRecentRooms());

  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('room');
    if (fromUrl) {
      const cleaned = normalizeRoomId(fromUrl);
      if (cleaned.length >= 4) return cleaned;
    }
    return null;
  });

  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_NAME_KEY, displayName);
    } catch {
      // Ignore storage failure
    }
  }, [displayName]);

  const handleEnterRoom = (roomId: string) => {
    const normalized = normalizeRoomId(roomId);
    if (normalized.length < 4) return;
    setActiveRoomId(normalized);
    setRecentRooms((prev) => {
      const next = [normalized, ...prev.filter((id) => id !== normalized)].slice(0, 3);
      try {
        localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    const url = new URL(window.location.href);
    url.searchParams.set('room', normalized);
    window.history.replaceState({}, '', url.toString());
  };

  const handleLeaveRoom = () => {
    setActiveRoomId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  };

  if (activeRoomId) {
    return (
      <ChatRoom
        roomId={activeRoomId}
        userId={userId}
        displayName={displayName}
        onDisplayNameChange={setDisplayName}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return (
    <RoomLobby
      displayName={displayName}
      onDisplayNameChange={setDisplayName}
      recentRooms={recentRooms}
      onEnterRoom={handleEnterRoom}
    />
  );
}
