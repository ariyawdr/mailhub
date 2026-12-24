import {
  buildThreadUrl,
  type ActionResultMessage,
  type EmailActionCommand,
  type OpenThreadCommand,
  type ReplyThreadCommand,
} from '@gmail-pulse/protocol';
import { getExtApi } from './browser-info.js';

function sanitizeMailUrl(rawUrl: string, accountIndex: number, threadId: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' && parsed.hostname === 'mail.google.com') {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe constructed URL.
  }
  return buildThreadUrl(accountIndex, threadId, 'inbox');
}

export async function handleOpenThread(cmd: OpenThreadCommand): Promise<ActionResultMessage> {
  const api = getExtApi();
  const safeUrl = sanitizeMailUrl(cmd.threadUrl, cmd.accountIndex, cmd.threadId);

  try {
    // Reuse an existing Gmail tab matching the same account index if already open,
    // otherwise open a fresh tab so the user stays in the exact Google session slot.
    const tabs = await api.tabs.query({ url: 'https://mail.google.com/*' });
    const accountPrefix = `https://mail.google.com/mail/u/${cmd.accountIndex}/`;
    const matchingTab = tabs.find(
      (t) => typeof t.id === 'number' && typeof t.url === 'string' && t.url.startsWith(accountPrefix),
    );

    if (matchingTab?.id !== undefined) {
      await api.tabs.update(matchingTab.id, { url: safeUrl, active: true });
      if (typeof matchingTab.windowId === 'number') {
        await api.windows.update(matchingTab.windowId, { focused: true });
      }
    } else {
      await api.tabs.create({ url: safeUrl, active: true });
    }

    return {
      type: 'ACTION_RESULT',
      requestId: cmd.requestId,
      action: 'open_thread',
      ok: true,
    };
  } catch (err) {
    return {
      type: 'ACTION_RESULT',
      requestId: cmd.requestId,
      action: 'open_thread',
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to open Gmail thread tab',
    };
  }
}

/**
 * Gmail's Atom feed is read-only. In Browser Bridge mode we gracefully open the
 * exact thread in the authenticated browser session so the user can complete
 * Mark-as-Read / Archive / Delete reliably without relying on fragile private RPC tokens.
 * Users who need headless mutations can enable the optional Gmail OAuth 2.0 mode.
 */
export async function handleEmailActionFallback(
  cmd: EmailActionCommand,
): Promise<ActionResultMessage> {
  const actionMap = {
    MARK_READ: 'mark_read',
    ARCHIVE: 'archive',
    DELETE: 'delete',
  } as const;

  const openRes = await handleOpenThread({
    type: 'OPEN_THREAD',
    requestId: cmd.requestId,
    accountIndex: cmd.accountIndex,
    accountEmail: cmd.accountEmail,
    threadId: cmd.threadId,
    threadUrl: cmd.threadUrl,
  });

  return {
    type: 'ACTION_RESULT',
    requestId: cmd.requestId,
    action: actionMap[cmd.type],
    ok: openRes.ok,
    fallbackOpened: openRes.ok,
    message: openRes.ok
      ? `Opened thread in browser to complete ${cmd.type.toLowerCase().replace('_', ' ')} (Atom feed is read-only; enable Gmail OAuth mode for silent actions).`
      : openRes.message,
  };
}

export async function handleReplyThread(cmd: ReplyThreadCommand): Promise<ActionResultMessage> {
  const api = getExtApi();
  const safeIndex = Number.isInteger(cmd.accountIndex) && cmd.accountIndex >= 0 ? cmd.accountIndex : 0;
  const replySubject = /^re:/i.test(cmd.subject.trim()) ? cmd.subject.trim() : `Re: ${cmd.subject.trim()}`;
  const composeUrl = new URL(`https://mail.google.com/mail/u/${safeIndex}/`);
  composeUrl.searchParams.set('view', 'cm');
  composeUrl.searchParams.set('fs', '1');
  if (cmd.toEmail.trim()) composeUrl.searchParams.set('to', cmd.toEmail.trim());
  if (replySubject) composeUrl.searchParams.set('su', replySubject);
  if (cmd.body.trim()) composeUrl.searchParams.set('body', cmd.body.trim());

  try {
    await api.tabs.create({ url: composeUrl.toString(), active: true });
    return {
      type: 'ACTION_RESULT',
      requestId: cmd.requestId,
      action: 'reply',
      ok: true,
      fallbackOpened: true,
      message: 'Opened pre-filled reply composer in browser.',
    };
  } catch (err) {
    return {
      type: 'ACTION_RESULT',
      requestId: cmd.requestId,
      action: 'reply',
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to open reply composer',
    };
  }
}
