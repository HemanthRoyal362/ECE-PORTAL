import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import DOMPurify from 'dompurify';
import { ChatMessage, User, PrivateMessage, Attachment, Reaction } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

interface Conversation {
  id: string;
  type: 'direct' | 'group';
  title: string;
  avatar: string | null;
  lastMessage: string | null;
  lastActivity: string | null;
  unreadCount: number;
  pinned: number | boolean;
}

interface Group {
  id: string;
  name: string;
}

interface Paginated<T> {
  messages: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

type SocketStatus = 'connecting' | 'connected' | 'disconnected' | 'reconnecting';

export interface SearchResult {
  type: 'direct' | 'group';
  id: string;
  content: string;
  timestamp: string;
  sender_id: number;
  sender_name: string;
  conversation_id?: number | null;
  group_id?: number | null;
  group_name?: string | null;
}

export interface PendingDirectChat {
  userId: number;
  userName: string;
}

interface ChatContextType {
  messages: ChatMessage[];
  privateMessages: PrivateMessage[];
  conversations: Conversation[];
  groups: Group[];
  groupMembers: Record<string, User[]>;
  onlineUsers: Set<number>;
  typingUsers: Set<number>;
  socketStatus: SocketStatus;
  socketRef: React.MutableRefObject<Socket | null>;
  pendingDirectChat: PendingDirectChat | null;
  openDirectChat: (userId: number, userName: string) => void;
  clearPendingDirectChat: () => void;
  fetchGroups: () => Promise<Group[]>;
  fetchGroupMembers: (groupId: string) => Promise<User[]>;
  fetchGroupMessages: (
    groupId: string,
    params?: { before?: string; limit?: number },
    signal?: AbortSignal
  ) => Promise<Paginated<ChatMessage>>;
  fetchMoreGroupMessages: (
    groupId: string
  ) => Promise<Paginated<ChatMessage>>;
  sendGroupMessage: (
    groupId: string,
    content: string,
    files?: File[],
    replyToId?: string
  ) => Promise<ChatMessage>;
  fetchConversations: () => Promise<Conversation[]>;
  fetchConversation: (
    userId: number,
    params?: { before?: string; limit?: number },
    signal?: AbortSignal
  ) => Promise<Paginated<PrivateMessage>>;
  fetchMoreConversation: (
    userId: number
  ) => Promise<Paginated<PrivateMessage>>;
  sendDirectMessage: (
    receiverId: number,
    content: string,
    files?: File[],
    replyToId?: string
  ) => Promise<PrivateMessage | null>;
  pinConversation: (type: 'direct' | 'group', id: string, pinned: boolean) => Promise<void>;
  markAsRead: (type: 'direct' | 'group', id: string) => Promise<void>;
  searchUsers: (query: string) => Promise<User[]>;
  setTyping: (targetId: string | number, type: 'typing' | 'stop_typing') => void;
  retryMessage: (m: ChatMessage | PrivateMessage) => Promise<void>;
  searchMessages: (query: string) => Promise<SearchResult[]>;
  deleteMessage: (m: ChatMessage | PrivateMessage) => Promise<void>;
  updateMessage: (
    m: ChatMessage | PrivateMessage,
    content: string
  ) => Promise<void>;
  toggleReaction: (msg: ChatMessage | PrivateMessage, emoji: string) => Promise<void>;
  handleFileSelect: (file: File, type: 'image' | 'document') => void;
  queuedFiles: File[];
  clearQueuedFiles: () => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

/** Map backend private message (created_at) to unified timestamp field */
const normalizePrivateMessage = (m: PrivateMessage): PrivateMessage => {
  const ts = m.timestamp || (m as any).created_at || '';
  return { ...m, timestamp: ts, created_at: ts };
};

// Utility to merge new private messages while filtering out any falsy entries
export const mergePrivateMessages = (
  prev: (PrivateMessage | null | undefined)[],
  incoming: (PrivateMessage | null | undefined)[]
): PrivateMessage[] => {
  const sanitizedPrev = prev.filter(m => m && m.id) as PrivateMessage[];
  const sanitizedIncoming = incoming.filter(m => m && m.id) as PrivateMessage[];
  const existing = new Set(sanitizedPrev.map(m => m.id));
  const filteredIncoming = sanitizedIncoming.filter(m => !existing.has(m.id));
  return [...sanitizedPrev, ...filteredIncoming];
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const socketUrl = apiBase.replace(/\/api$/, '');
  const socketUsesNgrokTunnel = (() => {
    try {
      const url = new URL(socketUrl, window.location.origin);
      return (
        url.hostname.endsWith('.ngrok-free.app') ||
        url.hostname.endsWith('.ngrok-free.dev') ||
        url.hostname.endsWith('.ngrok.app') ||
        url.hostname.endsWith('.ngrok.dev') ||
        url.hostname.endsWith('.ngrok.io')
      );
    } catch {
      return false;
    }
  })();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [privateMessages, setPrivateMessages] = useState<PrivateMessage[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupMembers, setGroupMembers] = useState<Record<string, User[]>>({});
  const [onlineUsers, setOnlineUsers] = useState<Set<number>>(new Set());
  const [typingUsers, setTypingUsers] = useState<Set<number>>(new Set());
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [pendingDirectChat, setPendingDirectChat] = useState<PendingDirectChat | null>(null);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('connecting');
  const socketRef = useRef<Socket | null>(null);
  const typingTimeoutsRef = useRef<Map<number, NodeJS.Timeout>>(new Map());
  const lastAccessedRef = useRef<Map<string, number>>(new Map());
  const { user } = useAuth();

  const handleFileSelect = useCallback(
    (file: File, _type: 'image' | 'document') => {
      setQueuedFiles(prev => [...prev, file]);
    },
    []
  );

  const clearQueuedFiles = useCallback(() => setQueuedFiles([]), []);

  const openDirectChat = useCallback((userId: number, userName: string) => {
    setPendingDirectChat({ userId, userName });
  }, []);

  const clearPendingDirectChat = useCallback(() => {
    setPendingDirectChat(null);
  }, []);

  const sortConversations = useCallback((list: Conversation[]) => {
    return [...list].sort((a, b) => {
      const pinDiff = Number(b.pinned) - Number(a.pinned);
      if (pinDiff !== 0) return pinDiff;
      return new Date(b.lastActivity || 0).getTime() - new Date(a.lastActivity || 0).getTime();
    });
  }, []);

  const fetchWithAuth = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}${url}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {}),
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.error || errorData.message || 'Request failed'
        );
      }

      if (
        response.status === 204 ||
        !response.headers.get('content-type')?.includes('json')
      ) {
        return null;
      }

      return response.json();
    },
    [apiBase]
  );

  const MAX_CACHED_MESSAGES = 500;

  const evictStaleMessages = useCallback(() => {
    setMessages(prev => {
      if (prev.length <= MAX_CACHED_MESSAGES) return prev;
      // Group messages by groupId, keep only the most recently accessed groups
      const groups = new Map<string, ChatMessage[]>();
      for (const m of prev) {
        const gid = m.groupId || '_';
        if (!groups.has(gid)) groups.set(gid, []);
        groups.get(gid)!.push(m);
      }
      const sorted = [...groups.entries()].sort((a, b) => {
        const aTime = lastAccessedRef.current.get(`group-${a[0]}`) || 0;
        const bTime = lastAccessedRef.current.get(`group-${b[0]}`) || 0;
        return bTime - aTime;
      });
      const kept: ChatMessage[] = [];
      for (const [, msgs] of sorted) {
        if (kept.length + msgs.length > MAX_CACHED_MESSAGES && kept.length > 0) break;
        kept.push(...msgs);
      }
      return kept;
    });

    setPrivateMessages(prev => {
      if (prev.length <= MAX_CACHED_MESSAGES) return prev;
      // Group by conversation partner
      const convos = new Map<number, PrivateMessage[]>();
      for (const m of prev) {
        const partnerId = m.sender_id === user?.id ? m.receiver_id : m.sender_id;
        if (!convos.has(partnerId)) convos.set(partnerId, []);
        convos.get(partnerId)!.push(m);
      }
      const sorted = [...convos.entries()].sort((a, b) => {
        const aTime = lastAccessedRef.current.get(`direct-${a[0]}`) || 0;
        const bTime = lastAccessedRef.current.get(`direct-${b[0]}`) || 0;
        return bTime - aTime;
      });
      const kept: PrivateMessage[] = [];
      for (const [, msgs] of sorted) {
        if (kept.length + msgs.length > MAX_CACHED_MESSAGES && kept.length > 0) break;
        kept.push(...msgs);
      }
      return kept;
    });
  }, [user?.id]);

  const uploadFile = useCallback(
    async (file: File, onProgress: (percent: number) => void) => {
      const token = localStorage.getItem('token');
      return new Promise<Attachment>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${apiBase}/uploads/chat`);
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        xhr.upload.onprogress = e => {
          if (e.lengthComputable) {
            onProgress(Math.round((e.loaded / e.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const res = JSON.parse(xhr.responseText);
              resolve(res as Attachment);
            } catch {
              reject(new Error('Invalid response'));
            }
          } else {
            reject(new Error('Upload failed'));
          }
        };
        xhr.onerror = () => reject(new Error('Upload failed'));
        const formData = new FormData();
        formData.append('file', file);
        xhr.send(formData);
      });
    },
    [apiBase]
  );

  const fetchGroups = useCallback(async (): Promise<Group[]> => {
    const data = await fetchWithAuth('/groups');
    const formatted = (data as { id: number | string; name: string }[]).map(g => ({
      id: g.id.toString(),
      name: g.name,
    }));
    setGroups(formatted);
    return formatted;
  }, [fetchWithAuth]);

  const groupMembersFetchedAt = useRef<Record<string, number>>({});

  const fetchGroupMembers = useCallback(
    async (groupId: string): Promise<User[]> => {
      const staleAfter = 60_000; // 60 seconds
      const lastFetched = groupMembersFetchedAt.current[groupId] || 0;
      if (groupMembers[groupId] && Date.now() - lastFetched < staleAfter) {
        return groupMembers[groupId];
      }
      const data = (await fetchWithAuth(`/groups/${groupId}/members`)) as User[];
      groupMembersFetchedAt.current[groupId] = Date.now();
      setGroupMembers(prev => ({ ...prev, [groupId]: data }));
      return data;
    },
    [groupMembers, fetchWithAuth]
  );

  const fetchGroupMessages = useCallback(
    async (
      groupId: string,
      params: { before?: string; limit?: number } = {},
      signal?: AbortSignal
    ): Promise<Paginated<ChatMessage>> => {
      const { before, limit } = params;
      const qs = `?limit=${limit ?? 50}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      lastAccessedRef.current.set(`group-${groupId}`, Date.now());
      const data = (await fetchWithAuth(`/chat/groups/${groupId}/messages${qs}`, { signal })) as Paginated<ChatMessage>;
      const withStatus = data.messages.map(m => ({ ...m, status: m.status ?? 'sent' }));
      setMessages(prev => {
        const existing = prev.filter(m => m.groupId === groupId);
        const others = prev.filter(m => m.groupId !== groupId);
        const combined = before ? [...withStatus, ...existing] : withStatus;
        const unique: ChatMessage[] = [];
        const seen = new Set<string>();
        for (const msg of combined) {
          if (!seen.has(msg.id)) {
            seen.add(msg.id);
            unique.push(msg);
          }
        }
        return [...others, ...unique];
      });
      evictStaleMessages();
      return { ...data, messages: withStatus };
    },
    [fetchWithAuth, evictStaleMessages]
  );

  const fetchMoreGroupMessages = async (
    groupId: string
  ): Promise<Paginated<ChatMessage>> => {
    const groupMsgs = messages
      .filter(m => m.groupId === groupId)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const oldest = groupMsgs[0];
    if (!oldest) {
      return { messages: [], nextCursor: null, hasMore: false };
    }
    return fetchGroupMessages(groupId, { before: oldest.timestamp });
  };

  const fetchConversations = useCallback(async (): Promise<Conversation[]> => {
    const data = await fetchWithAuth('/conversations');
    const convs = sortConversations(data as Conversation[]);
    setConversations(convs);
    return convs;
  }, [fetchWithAuth, sortConversations]);

  const fetchConversation = useCallback(
    async (
      userId: number,
      params: { before?: string; limit?: number } = {},
      signal?: AbortSignal
    ): Promise<Paginated<PrivateMessage>> => {
      lastAccessedRef.current.set(`direct-${userId}`, Date.now());
      const { before, limit } = params;
      const qs = `?limit=${limit ?? 50}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      const data = (await fetchWithAuth(`/messages/conversation/${String(userId)}${qs}`, { signal })) as Paginated<PrivateMessage>;
      const sanitized = (data.messages as (PrivateMessage | null | undefined)[]).filter(
        m => m && m.id
      ) as PrivateMessage[];
      const withStatus = sanitized.map(m => normalizePrivateMessage({
        ...m,
        status: m.is_read ? 'read' : m.delivered_at ? 'delivered' : 'sent',
      }));
      setPrivateMessages(prev => {
        const existing = prev.filter(
          m => m.sender_id === userId || m.receiver_id === userId
        );
        const others = prev.filter(
          m => m.sender_id !== userId && m.receiver_id !== userId
        );
        const merged = before
          ? mergePrivateMessages(withStatus, existing)
          : mergePrivateMessages([], withStatus);
        return [...others, ...merged];
      });
      evictStaleMessages();
      return { ...data, messages: withStatus };
    },
    [fetchWithAuth, evictStaleMessages]
  );

  const fetchMoreConversation = useCallback(
    async (userId: number): Promise<Paginated<PrivateMessage>> => {
      const convMsgs = privateMessages
        .filter(m => m.sender_id === userId || m.receiver_id === userId)
        .sort(
          (a, b) =>
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
      const oldest = convMsgs[0];
      if (!oldest) {
        return { messages: [], nextCursor: null, hasMore: false };
      }
      return fetchConversation(userId, { before: oldest.timestamp });
    },
    [fetchConversation, privateMessages]
  );

  const sendGroupMessage = async (
    groupId: string,
    content: string,
    files: File[] = [],
    replyToId?: string
  ): Promise<ChatMessage> => {
    const tempId = `temp-${Date.now()}`;
    const sanitizedContent = DOMPurify.sanitize(content);
    const optimistic: ChatMessage = {
      id: tempId,
      senderId: user?.id ?? 0,
      senderName: user?.name || '',
      senderRole: user?.role || '',
      content: sanitizedContent,
      timestamp: new Date().toISOString(),
      groupId,
      status: 'sending',
      sender_profileImage: user?.profileImage,
      attachments: files.map(f => ({
        url: '',
        type: f.type.startsWith('image/') ? 'image' : 'file',
        name: f.name,
        progress: 0,
      })),
    };
    setMessages(prev => [...prev, optimistic]);
    try {
      const uploaded: Attachment[] = [];
      await Promise.all(
        files.map((file, idx) =>
          uploadFile(file, percent =>
            setMessages(prev =>
              prev.map(m =>
                m.id === tempId
                  ? {
                      ...m,
                      attachments: m.attachments?.map((a, i) =>
                        i === idx ? { ...a, progress: percent } : a
                      ),
                    }
                  : m
              )
            )
          ).then(res => {
            uploaded[idx] = {
              id: res.id,
              url: res.url,
              type: res.type,
              name: res.name,
              downloadUrl: res.downloadUrl,
            };
            setMessages(prev =>
              prev.map(m =>
                m.id === tempId
                  ? {
                      ...m,
                      attachments: m.attachments?.map((a, i) =>
                        i === idx
                          ? {
                              ...a,
                              url: res.url,
                              downloadUrl: res.downloadUrl,
                              progress: 100,
                            }
                          : a
                      ),
                    }
                  : m
              )
            );
          })
        )
      );
      const raw = await fetchWithAuth(`/chat/groups/${groupId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: sanitizedContent, attachments: uploaded, replyToId: replyToId || null }),
      });

      const finalMessage: ChatMessage = {
        id: raw.id.toString(),
        senderId: Number(raw.sender_id),
        senderName: raw.sender_name,
        senderRole: raw.sender_role,
        timestamp: raw.timestamp,
        content: DOMPurify.sanitize(raw.content ?? ''),
        groupId: raw.group_id.toString(),
        sender_profileImage: raw.sender_profileImage,
        attachments: raw.attachments ?? [],
        status: 'sent',
        replyTo: raw.replyTo || null,
      };

      setMessages(prev => prev.map(m => (m.id === tempId ? finalMessage : m)));
      socketRef.current?.emit('group-message', { groupId, message: finalMessage });
      return finalMessage;
    } catch (e) {
      setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'failed' as const } : m));
      throw e;
    }
  };

  const sendDirectMessage = async (
    receiverId: number,
    content: string,
    files: File[] = [],
    replyToId?: string
  ): Promise<PrivateMessage | null> => {
    const tempId = `temp-${Date.now()}`;
    const sanitizedContent = DOMPurify.sanitize(content);
    const now = new Date().toISOString();
    const optimistic: PrivateMessage = {
      id: tempId,
      sender_id: user?.id ?? 0,
      receiver_id: receiverId,
      content: sanitizedContent,
      timestamp: now,
      created_at: now,
      sender_name: user?.name || '',
      message_type: 'text',
      is_read: 0,
      status: 'sending',
      sender_profileImage: user?.profileImage,
      attachments: files.map(f => ({
        url: '',
        type: f.type.startsWith('image/') ? 'image' : 'file',
        name: f.name,
        progress: 0,
      })),
    };
    setPrivateMessages(prev => mergePrivateMessages(prev, [optimistic]));
    try {
      const uploaded: Attachment[] = [];
      await Promise.all(
        files.map((file, idx) =>
          uploadFile(file, percent =>
            setPrivateMessages(prev =>
              prev.map(m =>
                m.id === tempId
                  ? {
                      ...m,
                      attachments: m.attachments?.map((a, i) =>
                        i === idx ? { ...a, progress: percent } : a
                      ),
                    }
                  : m
              )
            )
          ).then(res => {
            uploaded[idx] = {
              id: res.id,
              url: res.url,
              type: res.type,
              name: res.name,
              downloadUrl: res.downloadUrl,
            };
            setPrivateMessages(prev =>
              prev.map(m =>
                m.id === tempId
                  ? {
                      ...m,
                      attachments: m.attachments?.map((a, i) =>
                        i === idx
                          ? {
                              ...a,
                              url: res.url,
                              downloadUrl: res.downloadUrl,
                              progress: 100,
                            }
                          : a
                      ),
                    }
                  : m
              )
            );
          })
        )
      );
      const message = await fetchWithAuth('/messages/send', {
        method: 'POST',
        body: JSON.stringify({ receiverId, content: sanitizedContent, attachments: uploaded, replyToId: replyToId || null }),
      });
      if (message) {
        const finalMessage = normalizePrivateMessage({
          ...message,
          status: message.is_read
            ? 'read'
            : message.delivered_at
              ? 'delivered'
              : 'sent',
          content: DOMPurify.sanitize(message.content ?? ''),
        } as PrivateMessage);
        setPrivateMessages(prev => prev.map(m => (m.id === tempId ? finalMessage : m)));
        socketRef.current?.emit('private-message', { to: receiverId, message: finalMessage });
        return finalMessage;
      }
      setPrivateMessages(prev => prev.filter(m => m.id !== tempId));
      return null;
    } catch (e) {
      setPrivateMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'failed' as const } : m));
      throw e;
    }
  };

  const searchMessages = useCallback(
    async (query: string): Promise<SearchResult[]> => {
      if (!query.trim()) return [];
      const data = await fetchWithAuth(`/messages/search?q=${encodeURIComponent(query)}`);
      return (data?.results ?? []) as SearchResult[];
    },
    [fetchWithAuth]
  );

  const retryMessage = async (m: ChatMessage | PrivateMessage): Promise<void> => {
    const isGroup = (m as ChatMessage).groupId !== undefined;
    if (isGroup) {
      const gm = m as ChatMessage;
      setMessages(prev => prev.filter(msg => msg.id !== m.id));
      await sendGroupMessage(gm.groupId!, gm.content);
    } else {
      const pm = m as PrivateMessage;
      setPrivateMessages(prev => prev.filter(msg => msg.id !== m.id));
      await sendDirectMessage(pm.receiver_id, pm.content);
    }
  };

  const deleteMessage = async (
    m: ChatMessage | PrivateMessage
  ): Promise<void> => {
    const isGroup = (m as ChatMessage).groupId !== undefined;
    try {
      if (isGroup) {
        await fetchWithAuth(
          `/chat/groups/${(m as ChatMessage).groupId}/messages/${m.id}`,
          { method: 'DELETE' }
        );
        setMessages(prev => prev.filter(msg => msg.id !== m.id));
      } else {
        await fetchWithAuth(`/messages/${m.id}`, { method: 'DELETE' });
        setPrivateMessages(prev => prev.filter(msg => msg.id !== m.id));
      }
    } catch (e) {
      throw e;
    }
  };

  const updateMessage = async (
    m: ChatMessage | PrivateMessage,
    content: string
  ): Promise<void> => {
    const sanitized = DOMPurify.sanitize(content);
    const isGroup = (m as ChatMessage).groupId !== undefined;
    try {
      if (isGroup) {
        await fetchWithAuth(
          `/chat/groups/${(m as ChatMessage).groupId}/messages/${m.id}`,
          { method: 'PUT', body: JSON.stringify({ content: sanitized }) }
        );
        setMessages(prev =>
          prev.map(msg => (msg.id === m.id ? { ...msg, content: sanitized } : msg))
        );
      } else {
        await fetchWithAuth(`/messages/${m.id}`, {
          method: 'PUT',
          body: JSON.stringify({ content: sanitized }),
        });
        const editedAt = new Date().toISOString();
        setPrivateMessages(prev =>
          prev.map(msg =>
            msg.id === m.id
              ? { ...msg, content: sanitized, edited_at: editedAt }
              : msg
          )
        );
      }
    } catch (e) {
      throw e;
    }
  };

  const toggleReaction = async (
    msg: ChatMessage | PrivateMessage,
    emoji: string
  ): Promise<void> => {
    const isGroup = (msg as ChatMessage).groupId !== undefined;
    const url = isGroup
      ? `/chat/groups/${(msg as ChatMessage).groupId}/messages/${msg.id}/reactions`
      : `/messages/${msg.id}/reactions`;
    const data = await fetchWithAuth(url, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
    const mid = String(msg.id);
    const updatedReactions: Reaction[] = (data.reactions || []).map((r: Reaction) => ({
      emoji: r.emoji,
      count: Number(r.count),
      reacted: !!r.reacted,
    }));
    if (isGroup) {
      setMessages(prev =>
        prev.map(m => String(m.id) === mid ? { ...m, reactions: updatedReactions } : m)
      );
    } else {
      setPrivateMessages(prev =>
        prev.map(m => String(m.id) === mid ? { ...m, reactions: updatedReactions } : m)
      );
    }
  };

  const pinConversation = async (
    type: 'direct' | 'group',
    id: string,
    pinned: boolean
  ): Promise<void> => {
    const action = pinned ? 'unpin' : 'pin';
    await fetchWithAuth(`/conversations/${type}/${id}/${action}`, { method: 'POST' });
    setConversations(prev =>
      sortConversations(
        prev.map(c =>
          c.id === id && c.type === type ? { ...c, pinned: pinned ? 0 : 1 } : c
        )
      )
    );
  };

  const markAsRead = useCallback(
    async (type: 'direct' | 'group', id: string): Promise<void> => {
      const url =
        type === 'group'
          ? `/chat/groups/${id}/mark-read`
          : `/messages/mark-read/${id}`;
      await fetchWithAuth(url, { method: 'PUT' });
      setConversations(prev =>
        prev.map(c =>
          c.type === type && c.id === id ? { ...c, unreadCount: 0 } : c
        )
      );
    },
    [fetchWithAuth]
  );

  const searchUsers = useCallback(
    async (query: string): Promise<User[]> => {
      if (!query.trim()) return [];
      const data = await fetchWithAuth(
        `/users?search=${encodeURIComponent(query)}`
      );
      return (data as Array<Record<string, unknown>>).map(u => {
        const { profile_image, id, ...rest } = u as Record<string, unknown>;
        return {
          id: typeof id === 'number' ? id : Number(id),
          ...(rest as Omit<User, 'id' | 'profileImage'>),
          profileImage:
            ((u as Record<string, unknown>).profileImage as string | undefined) ??
            (profile_image as string | undefined),
        } as User;
      });
    },
    [fetchWithAuth]
  );

  const setTyping = useCallback(
    (targetId: string | number, type: 'typing' | 'stop_typing') => {
      const id = String(targetId);
      if (id.startsWith('group-')) socketRef.current?.emit(type, { room: id });
      else socketRef.current?.emit(type, { to: id });
    },
    []
  );

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!user || !token || socketRef.current) return;
    const socket = io(socketUrl, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      transports: socketUsesNgrokTunnel ? ['websocket'] : undefined,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');
      // Re-join group rooms after reconnect
      groups.forEach(g => socket.emit('join-room', `group-${g.id}`));
    });

    socket.on('disconnect', () => {
      setSocketStatus('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setSocketStatus('reconnecting');
    });

    socket.on('group-message', (message: ChatMessage) => {
      if (message.senderId === user?.id) return; // skip echoes
      const msgWithStatus = { ...message, status: message.status ?? 'sent' };
      // Append the incoming group message to the shared messages state
      setMessages(prev => [...prev, msgWithStatus]);
    });

    socket.on('private-message', (message: PrivateMessage) => {
      if (message.sender_id === user?.id) return; // skip echoes
      const status = message.is_read
        ? 'read'
        : message.delivered_at
          ? 'delivered'
          : 'sent';
      const msgWithStatus = normalizePrivateMessage({ ...message, status });
      setPrivateMessages(prev => [...prev, msgWithStatus]);
      socket.emit('message-delivered', { messageId: message.id });
    });

    socket.on('private-message-delete', (data: { messageId: number | string }) => {
      const id = String(data.messageId);
      setPrivateMessages(prev => prev.filter(m => String(m.id) !== id));
    });

    socket.on('chat-message-edit', (m: ChatMessage) => {
      setMessages(prev =>
        prev.map(msg => (msg.id === m.id ? { ...msg, ...m } : msg))
      );
    });

    socket.on('private-message-edit', (m: PrivateMessage) => {
      const status = m.is_read
        ? 'read'
        : m.delivered_at
          ? 'delivered'
          : 'sent';
      const msgWithStatus = { ...m, status };
      setPrivateMessages(prev =>
        prev.map(msg => (msg.id === m.id ? { ...msg, ...msgWithStatus } : msg))
      );
      socket.emit('message-delivered', { messageId: m.id });
    });

    socket.on('message-delivered', (data: { messageId: string }) => {
      const { messageId } = data;
      setPrivateMessages(prev =>
        prev.map(m => (m.id === messageId ? { ...m, status: 'delivered' } : m))
      );
      setMessages(prev =>
        prev.map(m => (m.id === messageId ? { ...m, status: 'delivered' } : m))
      );
    });

    socket.on('message-read', (data: { messageId: string }) => {
      const { messageId } = data;
      setPrivateMessages(prev =>
        prev.map(m => (m.id === messageId ? { ...m, status: 'read' } : m))
      );
      setMessages(prev =>
        prev.map(m => (m.id === messageId ? { ...m, status: 'read' } : m))
      );
    });

    socket.on('message-reaction', (data: {
      messageId: string;
      messageType: 'direct' | 'group';
      reactions: Reaction[];
      userId: number;
    }) => {
      const { messageId, messageType, reactions, userId: reactorId } = data;
      const mid = String(messageId);
      // For reactions from other users, "reacted" in the payload reflects the reactor's state,
      // not ours. We need to keep our own "reacted" flags intact.
      if (messageType === 'group') {
        setMessages(prev =>
          prev.map(m => String(m.id) === mid ? { ...m, reactions: reactions.map(r => ({
            ...r,
            reacted: reactorId === user?.id ? r.reacted : (m.reactions?.find(mr => mr.emoji === r.emoji)?.reacted ?? false)
          })) } : m)
        );
      } else {
        setPrivateMessages(prev =>
          prev.map(m => String(m.id) === mid ? { ...m, reactions: reactions.map(r => ({
            ...r,
            reacted: reactorId === user?.id ? r.reacted : (m.reactions?.find(mr => mr.emoji === r.emoji)?.reacted ?? false)
          })) } : m)
        );
      }
    });

    socket.on('group-member-change', ({ groupId }: { groupId: string }) => {
      // Invalidate the members cache for this group so the next fetch is fresh
      groupMembersFetchedAt.current[groupId] = 0;
      setGroupMembers(prev => {
        const updated = { ...prev };
        delete updated[groupId];
        return updated;
      });
    });

    socket.on('conversation_update', (summary: Conversation) => {
      setConversations(prev => {
        const idx = prev.findIndex(c => c.id === summary.id && c.type === summary.type);
        const updated = idx >= 0 ? [...prev] : [...prev, summary];
        updated[idx >= 0 ? idx : updated.length - 1] = summary;
        return sortConversations(updated);
      });
    });

    socket.on('user_online', (id: number) => {
      setOnlineUsers(prev => new Set(prev).add(id));
    });

    socket.on('user_offline', (id: number) => {
      setOnlineUsers(prev => {
        const s = new Set(prev);
        s.delete(id);
        return s;
      });
      setTypingUsers(prev => {
        const s = new Set(prev);
        s.delete(id);
        return s;
      });
    });

    // Use a ref to batch typing state updates, flushing on next microtask
    const pendingTypingRef = { current: null as NodeJS.Timeout | null };

    socket.on('typing', ({ from }: { from: number }) => {
      const existing = typingTimeoutsRef.current.get(from);
      if (existing) clearTimeout(existing);
      // Batch the state update
      if (!pendingTypingRef.current) {
        pendingTypingRef.current = setTimeout(() => {
          pendingTypingRef.current = null;
          setTypingUsers(prev => {
            const s = new Set(prev);
            // Add all users that have active timeouts
            typingTimeoutsRef.current.forEach((_, uid) => s.add(uid));
            return s;
          });
        }, 100);
      }
      // Auto-clear after 5 seconds
      const timeout = setTimeout(() => {
        typingTimeoutsRef.current.delete(from);
        setTypingUsers(prev => {
          const s = new Set(prev);
          s.delete(from);
          return s;
        });
      }, 5000);
      typingTimeoutsRef.current.set(from, timeout);
    });

    socket.on('stop_typing', ({ from }: { from: number }) => {
      const existing = typingTimeoutsRef.current.get(from);
      if (existing) {
        clearTimeout(existing);
        typingTimeoutsRef.current.delete(from);
      }
      setTypingUsers(prev => {
        const s = new Set(prev);
        s.delete(from);
        return s;
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, socketUrl, sortConversations]);

  useEffect(() => {
    if (socketRef.current && groups.length) {
      groups.forEach(g => socketRef.current?.emit('join-room', `group-${g.id}`));
    }
  }, [groups]);

  useEffect(() => {
    if (!user) return;
    fetchConversations();
  }, [user, fetchConversations]);

  return (
    <ChatContext.Provider
        value={{
          messages,
          privateMessages,
          conversations,
          groups,
          groupMembers,
          onlineUsers,
          typingUsers,
          socketStatus,
          socketRef,
          pendingDirectChat,
          openDirectChat,
          clearPendingDirectChat,
          fetchGroups,
          fetchGroupMembers,
          fetchGroupMessages,
          fetchMoreGroupMessages,
          sendGroupMessage,
          fetchConversations,
          fetchConversation,
          fetchMoreConversation,
          sendDirectMessage,
          pinConversation,
          markAsRead,
          searchUsers,
          setTyping,
          searchMessages,
          retryMessage,
          deleteMessage,
          updateMessage,
          toggleReaction,
          handleFileSelect,
          queuedFiles,
          clearQueuedFiles,
        }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export default ChatContext;
