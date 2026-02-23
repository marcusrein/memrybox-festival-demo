// Gift Box Types

export interface GiftBox {
  id: string;
  name: string;
  recipientName?: string;
  recipientEmail?: string;
  inviteCode: string;
  fingerprintId?: string;
  paymentStatus: 'pending' | 'paid' | 'failed';
  createdAt: string;
  updatedAt: string;
  ownerId: string;
}

export interface GiftMemory {
  id: string;
  boxId: string;
  contributorName: string;
  type: 'video' | 'audio' | 'photo' | 'text';
  mediaUrl?: string;
  textContent?: string;
  thumbnailUrl?: string;
  duration?: number; // seconds for video/audio
  order: number;
  createdAt: string;
}

export interface CreateGiftBoxRequest {
  name: string;
  recipientName?: string;
  recipientEmail?: string;
}

export interface CreateGiftBoxResponse {
  box: GiftBox;
  inviteUrl: string;
}

export interface AddGiftMemoryRequest {
  contributorName: string;
  type: GiftMemory['type'];
  mediaUrl?: string;
  textContent?: string;
}

export interface GetGiftBoxResponse {
  box: GiftBox;
  memories: GiftMemory[];
}

export interface GetInviteResponse {
  box: Pick<GiftBox, 'id' | 'name' | 'recipientName'>;
  contributorCount: number;
}
