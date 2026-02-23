/**
 * Gift API Service
 * Handles all API calls for the gift/memorial flow
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://api.memrybox.co/api';

interface GiftBox {
  id: string;
  name: string;
  recipientName?: string;
  recipientEmail?: string;
  inviteCode: string;
  paymentStatus: string;
  createdAt: string;
}

interface GiftMemory {
  id: string;
  contributorName: string;
  type: 'video' | 'audio' | 'photo' | 'text';
  mediaUrl?: string;
  textContent?: string;
  thumbnailUrl?: string;
  duration?: number;
  order: number;
  createdAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

class GiftApiService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = `${API_BASE}/v1/gift`;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      const data = await response.json();
      
      if (!response.ok) {
        return { success: false, error: data.error || 'Request failed' };
      }

      return data;
    } catch (error) {
      console.error('Gift API error:', error);
      return { success: false, error: 'Network error' };
    }
  }

  /**
   * Create a new gift box
   * @param params.objectId - Vision API object ID for recognition
   * @param params.paymentSessionId - Stripe payment session for verification
   */
  async createBox(params: {
    name: string;
    recipientName?: string;
    recipientEmail?: string;
    fingerprintId?: string;
    objectId?: string;
    paymentSessionId?: string;
  }): Promise<ApiResponse<{ box: GiftBox; inviteUrl: string }>> {
    return this.request('/boxes', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Get a gift box by ID (owner only)
   */
  async getBox(id: string): Promise<ApiResponse<{ box: GiftBox; memories: GiftMemory[] }>> {
    return this.request(`/boxes/${id}`);
  }

  /**
   * Get gift box info by invite code (for contributors)
   */
  async getByInviteCode(code: string): Promise<ApiResponse<{
    box: Pick<GiftBox, 'id' | 'name' | 'recipientName'>;
    contributorCount: number;
  }>> {
    return this.request(`/invite/${code}`);
  }

  /**
   * Add a memory to a gift box (no auth required)
   */
  async addMemory(boxId: string, params: {
    contributorName: string;
    type: 'video' | 'audio' | 'photo' | 'text';
    mediaUrl?: string;
    textContent?: string;
    thumbnailUrl?: string;
    duration?: number;
  }): Promise<ApiResponse<{ memory: GiftMemory }>> {
    return this.request(`/boxes/${boxId}/memories`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Delete a memory (owner only)
   */
  async deleteMemory(memoryId: string): Promise<ApiResponse<void>> {
    return this.request(`/memories/${memoryId}`, {
      method: 'DELETE',
    });
  }

  /**
   * Reorder memories in a gift box (owner only)
   */
  async reorderMemories(boxId: string, memoryIds: string[]): Promise<ApiResponse<void>> {
    return this.request(`/boxes/${boxId}/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ memoryIds }),
    });
  }

  /**
   * Get gift box for reveal (recipient view)
   */
  async getReveal(id: string): Promise<ApiResponse<{
    box: Pick<GiftBox, 'id' | 'name' | 'recipientName'>;
    memories: GiftMemory[];
  }>> {
    return this.request(`/reveal/${id}`);
  }
}

export const giftApi = new GiftApiService();
export type { GiftBox, GiftMemory, ApiResponse };
