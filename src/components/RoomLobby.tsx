import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { ArrowRight, Check, Copy, Hash, Link2, Plus, Share2 } from 'lucide-react';

interface RoomLobbyProps {
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  recentRooms: string[];
  onEnterRoom: (roomId: string) => void;
}

function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('room=')) {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://example.com/${trimmed}`);
      const fromParam = parsed.searchParams.get('room');
      if (fromParam) return fromParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    }
  } catch {
    // fall through
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

function generateRoomId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({
  displayName,
  onDisplayNameChange,
  recentRooms,
  onEnterRoom,
}) => {
  const [screen, setScreen] = useState<'create' | 'join'>('create');
  const [roomInput, setRoomInput] = useState('');
  const [generatedRoomId, setGeneratedRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedRecentId, setCopiedRecentId] = useState<string | null>(null);
  const joinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (screen === 'join') joinInputRef.current?.focus();
  }, [screen]);

  const handleGenerateRoom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setGeneratedRoomId(generateRoomId());
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractRoomCode(roomInput);
    if (cleaned.length < 4) {
      setError('Enter a valid Room ID (at least 4 characters) or paste an invite link.');
      return;
    }
    setError(null);
    onEnterRoom(cleaned);
  };

  const inviteUrlPreview = generatedRoomId ? `${window.location.origin}/?room=${generatedRoomId}` : '';

  const copyText = async (text: string, onOk: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onOk();
    } catch {
      // ignore
    }
  };

  const handleCopyGeneratedCode = async () => {
    if (!generatedRoomId) return;
    await copyText(generatedRoomId, () => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  const handleCopyGeneratedInvite = async () => {
    if (!generatedRoomId) return;
    await copyText(inviteUrlPreview, () => {
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    });
  };

  const handleNativeShare = async () => {
    if (!generatedRoomId || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Join my WebTalk room',
        text: `Join chat room ${generatedRoomId}`,
        url: inviteUrlPreview,
      });
    } catch {
      // dismissed
    }
  };

  const handleCopyRecentInvite = async (id: string) => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(id)}`;
    await copyText(url, () => {
      setCopiedRecentId(id);
      window.setTimeout(() => setCopiedRecentId(null), 1800);
    });
  };

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] flex items-center justify-center relative overflow-x-hidden px-4 sm:px-6 py-12">
      <div aria-hidden="true" className="pointer-events-none fixed -top-48 left-1/2 -translate-x-1/2 w-[880px] h-[440px] rounded-full bg-[#0071E3]/[0.07] blur-[130px]" />
      <main className="relative z-10 w-full max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 flex flex-col items-start">
            <span className="font-display text-sm font-semibold tracking-tight text-[#0A84FF]">WebTalk</span>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[52px] font-semibold tracking-tight text-[#F5F5F7] leading-[1.08] text-balance">
              Private rooms for effortless text and voice.
            </h1>
            <p className="mt-5 text-base sm:text-[17px] leading-relaxed text-[#A1A1AA] max-w-xl">
              Create a room in seconds, share a code or invite link, and chat in real time with voice notes. No sign-up required.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs sm:text-[13px] text-[#8E8E93]">
              <span>No account needed</span>
              <span aria-hidden="true">·</span>
              <span>Live voice waveforms</span>
              <span aria-hidden="true">·</span>
              <span>Instant invite links</span>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => { setError(null); setScreen('create'); }}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] shadow-[0_8px_24px_rgba(0,113,227,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]">
                <Plus className="w-4 h-4" strokeWidth={2.25} />
                <span>Create Room</span>
              </button>
              <button type="button" onClick={() => { setError(null); setGeneratedRoomId(null); setScreen('join'); }}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#1C1C20] hover:bg-[#26262B] border border-white/[0.09] text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30">
                <Hash className="w-4 h-4 text-[#A1A1AA]" />
                <span>Join Room</span>
              </button>
            </div>

            <div className="mt-8 w-full max-w-md">
              <label className="block text-xs font-medium text-[#A1A1AA] mb-2">Display name <span className="text-[#71717A]">(optional)</span></label>
              <input type="text" value={displayName} onChange={(e) => onDisplayNameChange(e.target.value.slice(0, 32))} placeholder="How others will see you"
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#141417] border border-white/[0.09] text-[15px] text-[#F5F5F7] placeholder:text-[#71717A] focus:outline-none focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/25 transition-all" />
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="bg-[#141417]/90 backdrop-blur-2xl border border-white/[0.09] rounded-[28px] shadow-[0_20px_60px_rgba(0,0,0,0.55)] p-6 sm:p-7 animate-panel-enter">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <p className="text-xs font-medium text-[#8E8E93] mb-1">{screen === 'create' ? 'Start a new room' : 'Join an existing room'}</p>
                  <h2 className="font-display text-2xl font-semibold text-[#F5F5F7]">{screen === 'create' ? 'Create a room' : 'Join a room'}</h2>
                </div>
                <div className="flex items-center p-1 rounded-xl bg-[#1C1C20] border border-white/[0.06]">
                  <button type="button" onClick={() => { setError(null); setScreen('create'); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${screen === 'create' ? 'bg-[#2C2C31] text-[#F5F5F7]' : 'text-[#A1A1AA] hover:text-[#F5F5F7]'}`}>Create</button>
                  <button type="button" onClick={() => { setError(null); setScreen('join'); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${screen === 'join' ? 'bg-[#2C2C31] text-[#F5F5F7]' : 'text-[#A1A1AA] hover:text-[#F5F5F7]'}`}>Join</button>
                </div>
              </div>

              {error && (
                <div role="alert" className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#FF453A]/10 border border-[#FF453A]/25 text-sm text-[#FF6961]">{error}</div>
              )}

              {screen === 'create' ? (
                <div className="space-y-5">
                  {!generatedRoomId ? (
                    <>
                      <p className="text-sm text-[#A1A1AA] leading-relaxed">Generate a secure-feeling room code you can share with others. They can join with the code or the invite link.</p>
                      <button type="button" onClick={handleGenerateRoom}
                        className="w-full min-h-[48px] px-5 rounded-2xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] shadow-[0_10px_28px_rgba(0,113,227,0.28)]">
                        <Plus className="w-4 h-4" />
                        <span>Generate Room ID</span>
                      </button>
                    </>
                  ) : (
                    <div className="space-y-4 animate-panel-enter">
                      <div className="p-4 rounded-2xl bg-[#1C1C20] border border-white/[0.08]">
                        <span className="block text-[11px] font-medium text-[#8E8E93] mb-1">Room Code</span>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono-tabular text-2xl sm:text-3xl font-semibold tracking-[0.18em] text-[#F5F5F7]">{generatedRoomId}</span>
                          <button type="button" onClick={handleCopyGeneratedCode}
                            className="min-h-[38px] px-3 rounded-xl bg-[#26262C] hover:bg-[#303038] border border-white/[0.08] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap">
                            {copiedCode ? <><Check className="w-3.5 h-3.5 text-[#30D158]" /><span>Copied</span></> : <><Copy className="w-3.5 h-3.5 text-[#A1A1AA]" /><span>Copy</span></>}
                          </button>
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-[#1C1C20] border border-white/[0.08]">
                        <span className="block text-[11px] font-medium text-[#8E8E93] mb-1">Invite link</span>
                        <p className="font-mono-tabular text-xs text-[#D4D4D8] break-all select-all">{inviteUrlPreview}</p>
                        <div className="mt-3 flex items-center gap-2">
                          <button type="button" onClick={handleCopyGeneratedInvite}
                            className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#26262C] hover:bg-[#303038] border border-white/[0.08] text-sm font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap">
                            {copiedInvite ? <><Check className="w-4 h-4 text-[#30D158]" /><span>Link Copied</span></> : <><Link2 className="w-4 h-4 text-[#A1A1AA]" /><span>Copy Invite Link</span></>}
                          </button>
                          {typeof navigator !== 'undefined' && 'share' in navigator && (
                            <button type="button" onClick={handleNativeShare} aria-label="Share invite"
                              className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-[#26262C] hover:bg-[#303038] border border-white/[0.08] text-[#F5F5F7] inline-flex items-center justify-center transition-colors">
                              <Share2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                      <button type="button" onClick={() => onEnterRoom(generatedRoomId)}
                        className="w-full min-h-[48px] px-5 rounded-2xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] shadow-[0_10px_28px_rgba(0,113,227,0.28)]">
                        <span>Enter Room</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => { setGeneratedRoomId(null); setError(null); }} className="w-full text-xs text-[#8E8E93] hover:text-[#F5F5F7] transition-colors py-1">
                        Generate a different code
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleJoinRoom} className="space-y-4">
                  <div>
                    <label htmlFor="room-code-input" className="block text-xs font-medium text-[#A1A1AA] mb-2">Room ID or invite link</label>
                    <input id="room-code-input" ref={joinInputRef} type="text" value={roomInput} onChange={(e) => { setRoomInput(e.target.value); setError(null); }}
                      placeholder="e.g. A7K2M9 or paste invite link" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#1C1C20] border border-white/[0.1] text-[15px] text-[#F5F5F7] placeholder:text-[#71717A] focus:outline-none focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/25 transition-all" />
                    <p className="mt-2 text-xs text-[#8E8E93]">Codes are not case-sensitive. You can also paste a full invite link.</p>
                  </div>
                  <button type="submit"
                    className="w-full min-h-[48px] px-5 rounded-2xl bg-[#0071E3] hover:bg-[#0A7FF5] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] shadow-[0_10px_28px_rgba(0,113,227,0.28)]">
                    <span>Join Room</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {recentRooms.length > 0 && (
                <div className="mt-7 pt-5 border-t border-white/[0.08]">
                  <p className="text-xs font-medium text-[#8E8E93] mb-3">Recent rooms</p>
                  <div className="flex flex-col gap-2">
                    {recentRooms.map((id) => (
                      <div key={id} className="flex items-center gap-2 p-2 rounded-xl bg-[#1C1C20]/70 border border-white/[0.05]">
                        <button type="button" onClick={() => onEnterRoom(id)} className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] text-left transition-colors">
                          <span className="font-mono-tabular text-sm font-medium text-[#F5F5F7] tracking-wide">{id}</span>
                          <span className="text-xs text-[#8E8E93] truncate">Rejoin room</span>
                        </button>
                        <button type="button" onClick={() => handleCopyRecentInvite(id)} aria-label={`Copy invite link for room ${id}`}
                          className="min-h-[34px] px-2.5 rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.06] inline-flex items-center gap-1.5 text-xs transition-colors shrink-0">
                          {copiedRecentId === id ? <><Check className="w-3.5 h-3.5 text-[#30D158]" /><span className="hidden sm:inline">Copied</span></> : <><Link2 className="w-3.5 h-3.5" /><span className="hidden sm:inline">Copy link</span></>}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <p className="mt-4 text-center text-xs text-[#71717A]">Messages and voice notes are shared live with people in the same room. (P2P encryption/signaling upgrades need backend changes.)</p>
          </div>
        </div>
      </main>
    </div>
  );
};
