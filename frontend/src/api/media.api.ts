import { apiClient } from './client';

export interface MediaUploadResponse {
  mediaId: string;
  mediaType: string;
  url: string;
}

export const mediaApi = {
  async upload(fileUri: string, fileName: string, mimeType: string, idempotencyKey: string) {
    const formData = new FormData();
    formData.append('file', {
      uri: fileUri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);
    formData.append('mediaType', 'IMAGE');

    return apiClient.post<MediaUploadResponse>('/v1/media/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'X-Idempotency-Key': idempotencyKey,
      },
    });
  },
};
