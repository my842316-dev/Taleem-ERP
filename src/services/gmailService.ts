import { clearCachedGmailAccessToken } from '../firebase';
import { buildRawMimeEmail, type GmailDraft } from '../utils/gmailMime';

export class GmailApiError extends Error {
  status: number;
  needsReauth: boolean;

  constructor(message: string, status: number, needsReauth = false) {
    super(message);
    this.name = 'GmailApiError';
    this.status = status;
    this.needsReauth = needsReauth;
  }
}

export async function sendGmailConfirmation(
  accessToken: string,
  draft: GmailDraft
): Promise<{ id: string; threadId?: string }> {
  const raw = buildRawMimeEmail(draft);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (!response.ok) {
    let apiMsg = `Gmail request failed (${response.status}).`;
    try {
      const data = (await response.json()) as {
        error?: { message?: string; status?: string };
      };
      if (data?.error?.message) {
        apiMsg = data.error.message;
      }
    } catch {
      // Ignore non-JSON error body
    }

    const needsReauth = response.status === 401 || response.status === 403;
    if (needsReauth) {
      clearCachedGmailAccessToken();
    }
    throw new GmailApiError(
      needsReauth
        ? 'Gmail sending permission expired or was not granted. Please sign in with Google again to connect Gmail.'
        : apiMsg,
      response.status,
      needsReauth
    );
  }

  const result = (await response.json()) as { id: string; threadId?: string };
  return result;
}
