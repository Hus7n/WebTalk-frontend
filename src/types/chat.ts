export type LobbyScreen = 'welcome' | 'create' | 'join';

export interface RoomUser {
  userId: string;
  displayName: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  kind: 'text' | 'audio';
  text?: string;
  audioDataUrl?: string;
  audioDuration?: number;
  waveform?: number[];
  senderId: string;
  senderName: string;
  createdAt: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
