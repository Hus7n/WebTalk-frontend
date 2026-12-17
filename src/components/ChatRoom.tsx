import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Copy,
  Link2,
  Mic,
  Pencil,
  RotateCcw,
  Send,
  Share2,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessage, ConnectionStatus, RoomUser } from '../types/chat';
import { AudioPlayer } from './AudioPlayer';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';

interface ChatRoomProps {
  roomId: string;
  userId: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  onLeaveRoom: () => void;
}

interface ServerMessage {
  type: string;
  payload?: any;
}

function formatMessageTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function makeId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getWsUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_WS_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  roomId,
  userId,
  displayName,
  onDisplayNameChange,
  onLeaveRoom,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<RoomUser[]>([{ userId, displayName: displayName || 'You' }]);
  const [userCount, setUserCount] = useState<number>(1);
  const [typingUsers, setTypingUsers] = useState<RoomUser[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [textInput, setTextInput] = useState('');
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(displayName);
  const [sendError, setSendError] = useState<string | null>(null);
  const [myServerId, setMyServerId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const participantsRef = useRef<HTMLDivElement | null>(null);
  const myServerIdRef = useRef<string | null>(null);
  const displayNameRef = useRef(displayName);

  const {
    isRecording,
    elapsedSeconds,
    liveLevels,
    recordedVoice,
    error: voiceError,
    startRecording,
    stopRecording,
    cancelRecording,
    clearRecordedVoice,
  } = useVoiceRecorder();

  const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;

  useEffect(() => { displayNameRef.current = displayName; }, [displayName]);
  useEffect(() => { myServerIdRef.current = myServerId; }, [myServerId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showParticipants && participantsRef.current && !participantsRef.current.contains(e.target as Node)) {
        setShowParticipants(false);
        setIsEditingName(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowParticipants(false);
        setShowInviteModal(false);
        setIsEditingName(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showParticipants]);

  useEffect(() => {
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      setConnectionStatus((prev) => (prev === 'connected' ? 'reconnecting' : prev === 'disconnected' ? 'connecting' : prev));
      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) return;
        setConnectionStatus('connected');
        // Existing backend expects {type:'join', payload:{roomId}}. Extra fields are harmless.
        ws.send(JSON.stringify({ type: 'join', payload: { roomId, displayName: displayNameRef.current || 'Guest' } }));
      };

      ws.onmessage = async (event) => {
        if (!isMounted) return;
        let data: ServerMessage;
        try {
          data = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }
        const payload = data.payload || {};

        if (data.type === 'id') {
          const sid = payload.senderId as string | undefined;
          if (sid) {
            setMyServerId(sid);
            myServerIdRef.current = sid;
          }
          return;
        }

        if (data.type === 'chat') {
          if (payload.senderId === myServerIdRef.current) return; // optimistic echo
          const msg: ChatMessage = {
            id: makeId(),
            roomId,
            kind: 'text',
            text: typeof payload.message === 'string' ? payload.message : '',
            senderId: String(payload.senderId || 'unknown'),
            senderName: String(payload.senderName || 'Guest'),
            createdAt: Date.now(),
          };
          setMessages((prev) => [...prev, msg]);
          return;
        }

        if (data.type === 'audio-message') {
          if (payload.senderId === myServerIdRef.current) return; // optimistic echo
          const audioDataUrl = typeof payload.audio === 'string' ? payload.audio : '';
          if (audioDataUrl.startsWith('blob:')) return; // cannot resolve across clients
          const msg: ChatMessage = {
            id: makeId(),
            roomId,
            kind: 'audio',
            audioDataUrl,
            audioDuration: typeof payload.audioDuration === 'number' ? payload.audioDuration : undefined,
            waveform: Array.isArray(payload.waveform) ? payload.waveform : undefined,
            senderId: String(payload.senderId || 'unknown'),
            senderName: String(payload.senderName || 'Guest'),
            createdAt: Date.now(),
          };
          setMessages((prev) => [...prev, msg]);
          return;
        }

        if (data.type === 'userCount') {
          if (typeof payload.count === 'number') setUserCount(payload.count);
          if (Array.isArray(payload.users)) {
            setUsers(payload.users.map((u: any) => ({ userId: String(u.userId), displayName: String(u.displayName || 'Guest') })));
          }
          return;
        }

        if (data.type === 'typing:state') {
          const list = Array.isArray(payload.typingUsers)
            ? payload.typingUsers.map((u: any) => ({ userId: String(u.userId), displayName: String(u.displayName || 'Guest') }))
            : [];
          setTypingUsers(list.filter((u: any) => u.userId !== myServerIdRef.current && u.userId !== userId));
          return;
        }

        // Forward-compat if backend is upgraded to echoroom-style protocol
        if (data.type === 'room:state' && Array.isArray(payload.messages)) {
          setMessages(payload.messages as ChatMessage[]);
          if (Array.isArray(payload.users)) setUsers(payload.users);
          if (typeof payload.userCount === 'number') setUserCount(payload.userCount);
          return;
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setConnectionStatus('reconnecting');
        reconnectTimeoutRef.current = window.setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        try { ws.close(); } catch { /* ignore */ }
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeoutRef.current !== null) window.clearTimeout(reconnectTimeoutRef.current);
      if (typingTimeoutRef.current !== null) window.clearTimeout(typingTimeoutRef.current);
      if (wsRef.current) {
        try { wsRef.current.close(); } catch { /* ignore */ }
      }
    };
  }, [roomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingUsers.length]);

  const emitTyping = (isTyping: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'typing:update', payload: { isTyping } }));
  };

  const handleInputChange = (val: string) => {
    setTextInput(val);
    setSendError(null);
    emitTyping(val.trim().length > 0);
    if (typingTimeoutRef.current !== null) window.clearTimeout(typingTimeoutRef.current);
    if (val.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => emitTyping(false), 2200);
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim().slice(0, 32);
    onDisplayNameChange(trimmed);
    setIsEditingName(false);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'user:rename', payload: { displayName: trimmed || 'Guest' } }));
    }
  };

  const handleSendText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setSendError('Reconnecting to room. Please try again in a moment.');
      return;
    }
    ws.send(JSON.stringify({ type: 'chat', payload: { message: trimmed, roomId, senderName: displayName.trim() || 'Guest' } }));
    setMessages((prev) => [...prev, { id: makeId(), roomId, kind: 'text', text: trimmed, senderId: myServerId || userId, senderName: displayName.trim() || 'You', createdAt: Date.now() }]);
    setTextInput('');
    emitTyping(false);
    inputRef.current?.focus();
  };

  const handleSendVoice = async () => {
    if (!recordedVoice) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setSendError('Reconnecting to room. Please try again in a moment.');
      return;
    }
    // Send data URL so other clients can play it (current backend relays payload as-is)
    ws.send(JSON.stringify({
      type: 'audio-message',
      payload: {
        roomId,
        audio: recordedVoice.dataUrl,
        audioDuration: recordedVoice.duration,
        waveform: recordedVoice.waveform,
        senderName: displayName.trim() || 'Guest',
      },
    }));
    setMessages((prev) => [...prev, {
      id: makeId(),
      roomId,
      kind: 'audio',
      audioDataUrl: recordedVoice.dataUrl,
      audioDuration: recordedVoice.duration,
      waveform: recordedVoice.waveform,
      senderId: myServerId || userId,
      senderName: displayName.trim() || 'You',
      createdAt: Date.now(),
    }]);
    clearRecordedVoice();
  };

  const handleCopyRoomId = async () => {
    try { await navigator.clipboard.writeText(roomId); setCopiedRoomId(true); window.setTimeout(() => setCopiedRoomId(false), 1800); } catch { /* ignore */ }
  };
  const handleCopyInvite = async () => {
    try { await navigator.clipboard.writeText(inviteUrl); setCopiedInvite(true); window.setTimeout(() => setCopiedInvite(false), 1800); } catch { /* ignore */ }
  };
  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try { await navigator.share({ title: `WebTalk ${roomId}`, text: `Join my chat room (${roomId})`, url: inviteUrl }); } catch { /* dismissed */ }
  };

  const myLabel = (id: string) => id === (myServerId || userId);

  return (
    <div className="h-screen bg-[#0A0A0C] text-[#F5F5F7] flex flex-col overflow-hidden relative">
      <div aria-hidden="true" className="pointer-events-none absolute -top-36 left-1/2 -translate-x-1/2 w-[680px] h-[260px] rounded-full bg-[#0071E3]/[0.05] blur-[110px]" />
      <header className="sticky top-0 z-30 bg-[#141417]/82 backdrop-blur-2xl border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={onLeaveRoom} aria-label="Leave chat room"
              className="min-h-[40px] px-2.5 -ml-2 rounded-xl text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]">
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Leave</span>
            </button>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h1 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-[#F5F5F7] truncate">WebTalk</h1>
                {connectionStatus !== 'connected' && <span className="text-xs text-[#FF9F0A] whitespace-nowrap">{connectionStatus === 'connecting' ? 'Connecting...' : 'Reconnecting...'}</span>}
              </div>
              <div className="flex items-center gap-2 text-xs text-[#A1A1AA] whitespace-nowrap">
                <button type="button" onClick={handleCopyRoomId} title="Copy Room ID" className="inline-flex items-center gap-1.5 hover:text-[#F5F5F7] transition-colors focus-visible:outline-none focus-visible:text-[#0A84FF]">
                  <span className="text-[#8E8E93]">Room</span>
                  <span className="font-mono-tabular font-medium text-[#0A84FF]">{roomId}</span>
                  {copiedRoomId ? <Check className="w-3 h-3 text-[#30D158]" /> : <Copy className="w-3 h-3 opacity-60" />}
                </button>
                <span aria-hidden="true" className="text-[#52525B]">Â·</span>
                <div ref={participantsRef} className="relative">
                  <button type="button" onClick={() => { setDraftName(displayName); setShowParticipants((p) => !p); }}
                    className="inline-flex items-center gap-1.5 hover:text-[#F5F5F7] transition-colors font-mono-tabular focus-visible:outline-none focus-visible:text-[#0A84FF]">
                    <Users className="w-3 h-3 text-[#30D158]" />
                    <span>{userCount} {userCount === 1 ? 'person' : 'people'}</span>
                  </button>
                  {showParticipants && (
                    <div className="absolute left-0 top-full mt-2 w-64 rounded-2xl bg-[#1C1C20]/95 backdrop-blur-2xl border border-white/[0.09] shadow-[0_16px_40px_rgba(0,0,0,0.65)] p-3 z-40 animate-panel-enter">
                      <p className="text-xs font-medium text-[#A1A1AA] mb-2 px-1">In this room ({userCount})</p>
                      <ul className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                        {(users.length ? users : [{ userId: myServerId || userId, displayName: displayName || 'You' }]).map((u) => (
                          <li key={u.userId} className="px-2 py-1.5 rounded-xl text-sm text-[#F5F5F7] flex items-center justify-between gap-2">
                            <span className="truncate">{u.displayName || 'Guest'}</span>
                            {myLabel(u.userId) && (
                              <button type="button" onClick={() => { setDraftName(displayName); setIsEditingName((p) => !p); }} className="text-[11px] text-[#0A84FF] hover:text-[#409CFF] inline-flex items-center gap-1 shrink-0">
                                <Pencil className="w-3 h-3" /><span>You</span>
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                      {isEditingName && (
                        <form onSubmit={handleSaveName} className="mt-2.5 pt-2.5 border-t border-white/[0.08] flex items-center gap-1.5">
                          <input type="text" value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Display name" maxLength={32} autoFocus
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#141417] border border-white/[0.1] text-xs text-[#F5F5F7] placeholder:text-[#71717A] focus:outline-none focus:border-[#0A84FF]" />
                          <button type="submit" className="h-8 px-2.5 rounded-lg bg-[#0071E3] hover:bg-[#0A7FF5] text-xs font-medium text-white shrink-0">Save</button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={handleCopyInvite}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C1C20] hover:bg-[#26262B] border border-white/[0.08] text-xs sm:text-[13px] font-medium text-[#F5F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]">
              {copiedInvite ? <><Check className="w-3.5 h-3.5 text-[#30D158]" /><span>Link Copied</span></> : <><Link2 className="w-3.5 h-3.5 text-[#A1A1AA]" /><span className="hidden sm:inline">Copy Link</span><span className="sm:hidden">Copy</span></>}
            </button>
            <button type="button" onClick={() => setShowInviteModal(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0071E3] hover:bg-[#0A7FF5] text-xs sm:text-[13px] font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] shadow-[0_4px_14px_rgba(0,113,227,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]">
              <UserPlus className="w-3.5 h-3.5" /><span>Invite</span>
            </button>
          </div>
        </div>
      </header>

      {showInviteModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="invite-modal-title" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-panel-enter" onClick={() => setShowInviteModal(false)}>
          <div className="w-full max-w-md bg-[#141417] border border-white/[0.09] rounded-[28px] shadow-[0_28px_72px_rgba(0,0,0,0.75)] p-6 sm:p-7" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="invite-modal-title" className="font-display text-xl font-semibold text-[#F5F5F7]">Invite to Room</h2>
                <p className="mt-1 text-sm text-[#A1A1AA]">Anyone with this room code or link can join your live session.</p>
              </div>
              <button type="button" onClick={() => setShowInviteModal(false)} aria-label="Close invite modal" className="min-h-[36px] min-w-[36px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F5F5F7] flex items-center justify-center transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-5 p-4 rounded-2xl bg-[#1C1C20] border border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] font-medium text-[#8E8E93] mb-0.5">Room Code</span>
                <span className="font-mono-tabular text-2xl font-semibold tracking-widest text-[#F5F5F7]">{roomId}</span>
              </div>
              <button type="button" onClick={handleCopyRoomId} className="min-h-[38px] px-3.5 rounded-xl bg-[#26262C] hover:bg-[#303038] border border-white/[0.08] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap">
                {copiedRoomId ? <><Check className="w-3.5 h-3.5 text-[#30D158]" /><span>Copied</span></> : <><Copy className="w-3.5 h-3.5 text-[#A1A1AA]" /><span>Copy Code</span></>}
              </button>
            </div>
            <div className="mt-3 p-4 rounded-2xl bg-[#1C1C20] border border-white/[0.08]">
              <span className="block text-[11px] font-medium text-[#8E8E93] mb-1">Invite Link</span>
              <p className="font-mono-tabular text-xs text-[#D4D4D8] break-all select-all">{inviteUrl}</p>
              <div className="mt-3.5 flex items-center gap-2">
                <button type="button" onClick={handleCopyInvite} className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap">
                  {copiedInvite ? <><Check className="w-4 h-4" /><span>Invite Link Copied</span></> : <><Link2 className="w-4 h-4" /><span>Copy Invite Link</span></>}
                </button>
                {typeof navigator !== 'undefined' && 'share' in navigator && (
                  <button type="button" onClick={handleNativeShare} aria-label="Share via device sheet" className="min-h-[42px] px-4 rounded-xl bg-[#26262C] hover:bg-[#303038] border border-white/[0.08] text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap">
                    <Share2 className="w-4 h-4" /><span>Share</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto chat-scroll relative z-10">
        <div className="max-w-3xl mx-auto w-full min-h-full px-4 sm:px-6 py-6 flex flex-col">
          {messages.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12">
              <div className="max-w-sm w-full text-center flex flex-col items-center">
                <div className="w-12 h-12 rounded-2xl bg-[#141417] border border-white/[0.08] flex items-center justify-center mb-4">
                  <Mic className="w-5 h-5 text-[#0A84FF]" />
                </div>
                <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Room {roomId} is ready</h2>
                <p className="mt-1.5 text-sm text-[#A1A1AA] leading-relaxed">Share the room code or invite link so others can join, then start sending messages or voice notes.</p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button type="button" onClick={handleCopyRoomId} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1C1C20] hover:bg-[#26262B] border border-white/[0.08] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-2 transition-colors whitespace-nowrap">
                    {copiedRoomId ? <><Check className="w-3.5 h-3.5 text-[#30D158]" /><span>Copied Code</span></> : <><Copy className="w-3.5 h-3.5 text-[#A1A1AA]" /><span>Copy Room ID</span></>}
                  </button>
                  <button type="button" onClick={handleCopyInvite} className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0071E3] hover:bg-[#0A7FF5] text-xs font-medium text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap">
                    {copiedInvite ? <><Check className="w-3.5 h-3.5" /><span>Invite Copied</span></> : <><Link2 className="w-3.5 h-3.5" /><span>Copy Invite Link</span></>}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 mt-auto">
              {messages.map((msg, index) => {
                const isOwn = msg.senderId === (myServerId || userId);
                const prev = index > 0 ? messages[index - 1] : null;
                const next = index < messages.length - 1 ? messages[index + 1] : null;
                const isFirstInGroup = !prev || prev.senderId !== msg.senderId;
                const isLastInGroup = !next || next.senderId !== msg.senderId;
                const bubbleRounding = isOwn
                  ? (isLastInGroup ? 'rounded-[20px] rounded-br-[6px]' : 'rounded-[20px]')
                  : (isLastInGroup ? 'rounded-[20px] rounded-bl-[6px]' : 'rounded-[20px]');
                return (
                  <div key={msg.id} className={`flex flex-col animate-message-enter ${isOwn ? 'items-end' : 'items-start'} ${isFirstInGroup && index > 0 ? 'mt-3' : ''}`}>
                    {!isOwn && isFirstInGroup && <span className="text-xs font-medium text-[#A1A1AA] ml-1.5 mb-1">{msg.senderName}</span>}
                    <div className={`max-w-[85%] sm:max-w-[72%] px-4 py-2.5 ${bubbleRounding} ${isOwn ? 'bg-[#0071E3] text-white shadow-[0_6px_20px_rgba(0,113,227,0.22)]' : 'bg-[#222226] text-[#F5F5F7] border border-white/[0.06] shadow-[0_4px_16px_rgba(0,0,0,0.25)]'}`}>
                      {msg.kind === 'audio' && msg.audioDataUrl ? (
                        <AudioPlayer src={msg.audioDataUrl} durationHint={msg.audioDuration} waveform={msg.waveform} variant={isOwn ? 'outgoing' : 'incoming'} />
                      ) : (
                        <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                      )}
                    </div>
                    {isLastInGroup && <span className="mt-1 px-1.5 text-[11px] font-mono-tabular text-[#8E8E93]">{formatMessageTime(msg.createdAt)}</span>}
                  </div>
                );
              })}
              {typingUsers.length > 0 && (
                <div className="flex items-center gap-2 mt-2 ml-1 text-xs text-[#A1A1AA] animate-message-enter">
                  <span>{typingUsers.map((u) => u.displayName).join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      <footer className="relative z-20 bg-[#141417]/88 backdrop-blur-2xl border-t border-white/[0.08]">
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-3.5 flex flex-col gap-2.5">
          {(voiceError || sendError) && (
            <div role="alert" className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#FF453A]/10 border border-[#FF453A]/25 text-xs text-[#FF6961]">
              <span>{voiceError || sendError}</span>
              <button type="button" onClick={() => setSendError(null)} aria-label="Dismiss error" className="p-1 hover:text-white transition-colors"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {isRecording ? (
            <div className="animate-panel-enter flex items-center justify-between gap-3 bg-[#1C1C20] border border-[#FF453A]/35 rounded-2xl px-4 py-2.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A] animate-pulse shrink-0" />
                <span className="text-xs font-medium text-[#F5F5F7] whitespace-nowrap">Recording</span>
                <div className="flex-1 h-7 flex items-center gap-[3px] min-w-0 max-w-xs overflow-hidden">
                  {liveLevels.map((level, idx) => (
                    <span key={idx} style={{ height: `${Math.max(18, Math.round(level * 100))}%` }} className="flex-1 rounded-full bg-[#FF453A]/80 transition-[height] duration-75" />
                  ))}
                </div>
                <span className="font-mono-tabular text-xs font-medium text-[#F5F5F7] shrink-0">{formatTimer(elapsedSeconds)}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={cancelRecording} className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.06] transition-colors whitespace-nowrap">Cancel</button>
                <button type="button" onClick={stopRecording} className="min-h-[38px] px-3.5 rounded-xl bg-[#FF453A] hover:bg-[#FF5B52] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap">
                  <Square className="w-3 h-3 fill-current" /><span>Stop</span>
                </button>
              </div>
            </div>
          ) : recordedVoice ? (
            <div className="animate-panel-enter flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-[#1C1C20] border border-white/[0.09] rounded-2xl px-4 py-2.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-xs font-medium text-[#A1A1AA] shrink-0">Preview</span>
                <AudioPlayer src={recordedVoice.dataUrl} durationHint={recordedVoice.duration} waveform={recordedVoice.waveform} variant="preview" />
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button type="button" onClick={clearRecordedVoice} aria-label="Discard voice message" title="Discard" className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-[#FF453A]/15 text-[#A1A1AA] hover:text-[#FF453A] flex items-center justify-center transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
                <button type="button" onClick={startRecording} aria-label="Re-record voice message" title="Re-record" className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[#D4D4D8] flex items-center justify-center transition-colors">
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button type="button" onClick={handleSendVoice} className="min-h-[40px] px-4 rounded-xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap">
                  <Send className="w-3.5 h-3.5" /><span>Send Voice</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSendText} className="flex items-center gap-2.5">
              <input ref={inputRef} type="text" value={textInput} onChange={(e) => handleInputChange(e.target.value)} placeholder="Type a message..." maxLength={2000} aria-label="Message text"
                className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#1C1C20] border border-white/[0.09] text-[15px] text-[#F5F5F7] placeholder:text-[#8E8E93] focus:outline-none focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/25 transition-all" />
              <button type="submit" disabled={textInput.trim().length === 0}
                className={`min-h-[44px] px-5 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${textInput.trim().length > 0 ? 'bg-[#0071E3] hover:bg-[#0A7FF5] text-white shadow-[0_6px_18px_rgba(0,113,227,0.28)]' : 'bg-[#1C1C20] text-[#71717A] border border-white/[0.06] cursor-not-allowed'}`}>
                <span>Send</span>
              </button>
              <button type="button" onClick={startRecording} aria-label="Record voice message"
                className="min-h-[44px] px-3.5 sm:px-4 rounded-2xl bg-[#1C1C20] hover:bg-[#26262B] border border-white/[0.09] text-[#F5F5F7] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]">
                <Mic className="w-4 h-4 text-[#0A84FF]" />
                <span className="hidden sm:inline">Record</span>
              </button>
            </form>
          )}
          <p className="text-[10px] text-[#71717A] text-center">Note: this uses your existing WebSocket backend (messages relay live). Some EchoRoom features need backend upgrades.</p>
        </div>
      </footer>
    </div>
  );
};





