import type {
  DesktopToExtensionMessage,
  ExtensionToDesktopMessage,
} from './index.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isExtensionMessage(value: unknown): value is ExtensionToDesktopMessage {
  if (!isRecord(value) || typeof value['type'] !== 'string') {
    return false;
  }
  switch (value['type']) {
    case 'AUTH':
      return (
        typeof value['token'] === 'string' &&
        typeof value['protocolVersion'] === 'number' &&
        typeof value['browser'] === 'string'
      );
    case 'SYNC':
      return (
        typeof value['protocolVersion'] === 'number' &&
        isRecord(value['payload']) &&
        Array.isArray(value['payload']['accounts']) &&
        typeof value['payload']['totalUnread'] === 'number'
      );
    case 'ACTION_RESULT':
      return (
        typeof value['requestId'] === 'string' &&
        typeof value['action'] === 'string' &&
        typeof value['ok'] === 'boolean'
      );
    case 'PONG':
      return typeof value['timestamp'] === 'number';
    case 'STATUS':
      return typeof value['state'] === 'string';
    default:
      return false;
  }
}

export function isDesktopMessage(value: unknown): value is DesktopToExtensionMessage {
  if (!isRecord(value) || typeof value['type'] !== 'string') {
    return false;
  }
  switch (value['type']) {
    case 'AUTH_OK':
      return typeof value['protocolVersion'] === 'number';
    case 'AUTH_ERROR':
      return typeof value['code'] === 'string' && typeof value['message'] === 'string';
    case 'OPEN_THREAD':
      return (
        typeof value['requestId'] === 'string' &&
        typeof value['accountIndex'] === 'number' &&
        typeof value['threadUrl'] === 'string'
      );
    case 'REFRESH_NOW':
      return typeof value['requestId'] === 'string';
    case 'MARK_READ':
    case 'ARCHIVE':
    case 'DELETE':
      return (
        typeof value['requestId'] === 'string' &&
        typeof value['accountIndex'] === 'number' &&
        typeof value['threadUrl'] === 'string'
      );
    case 'REPLY_THREAD':
      return (
        typeof value['requestId'] === 'string' &&
        typeof value['accountIndex'] === 'number' &&
        typeof value['body'] === 'string' &&
        typeof value['threadUrl'] === 'string'
      );
    case 'UPDATE_CONFIG':
      return typeof value['pollIntervalSeconds'] === 'number';
    case 'PING':
      return typeof value['timestamp'] === 'number';
    default:
      return false;
  }
}
