import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { ChatMessage, PrivateMessage, User, ReplyTo } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';

import ConversationList from './ConversationList';
import ChatWindow from './ChatWindow';

// Theme colors — use CSS variables via Tailwind classes (bg-chat, bg-chat-soft, etc.)

interface ChatSidebarProps {
  isOpen: boolean;
  expanded: boolean;
  onToggle: () => void;
  onExpandedChange: (value: boolean) => void;
}

interface ConversationSummary {
  type: 'direct' | 'group';
  id: string | number;
  title: string;
  avatar?: string;
  unreadCount?: number;
}

const ConversationButton: React.FC<{
  convo: ConversationSummary;
  onClick: () => void;
}> = ({ convo, onClick }) => {
  const avatarSrc = useProfileImageSrc(convo.avatar);
  return (
    <button onClick={onClick} className="relative">
      <Avatar className="h-8 w-8">
        {avatarSrc && <AvatarImage src={avatarSrc} alt={convo.title} />}
        <AvatarFallback className="bg-primary text-primary-foreground">
          {convo.title.charAt(0)}
        </AvatarFallback>
      </Avatar>
      {convo.unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center">
          {convo.unreadCount}
        </span>
      )}
    </button>
  );
};

const ChatSidebar: React.FC<ChatSidebarProps> = ({
  isOpen,
  expanded,
  onToggle,
  onExpandedChange
}) => {
  const { user } = useAuth();
  const {
    conversations,
    fetchConversations,
    fetchConversation,
    fetchMoreConversation,
    fetchGroupMessages,
    fetchMoreGroupMessages,
    privateMessages,
    messages,
    sendDirectMessage,
    sendGroupMessage,
    markAsRead,
    pinConversation,
    fetchGroups,
    onlineUsers,
    typingUsers,
    setTyping,
    searchUsers,
    socketRef,
    pendingDirectChat,
    clearPendingDirectChat,
  } = useChat();

  const [activeChat, setActiveChat] = useState<{
    type: 'direct' | 'group';
    id: string;
    title: string;
  } | null>(null);
  const [directMessages, setDirectMessages] = useState<PrivateMessage[]>([]);
  const [groupMessages, setGroupMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<{ file: File; preview: string }[]>([]);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'dms' | 'groups'>('all');
  const [hasMore, setHasMore] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const typingRef = useRef(false);
  const [isGroupDialogOpen, setIsGroupDialogOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [replyingTo, setReplyingTo] = useState<(ChatMessage | PrivateMessage) | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchGroups().catch(() => { });
    fetchConversations().catch(() => { });
  }, [fetchGroups, fetchConversations]);

  // React to openDirectChat calls from other components
  useEffect(() => {
    if (!pendingDirectChat) return;
    const { userId, userName } = pendingDirectChat;
    setActiveChat({ type: 'direct', id: String(userId), title: userName });
    clearPendingDirectChat();
  }, [pendingDirectChat, clearPendingDirectChat]);

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    const handler = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await searchUsers(search);
        setSearchResults(results.filter(u => u.id !== user?.id));
      } catch {
        // ignore
      } finally {
        setSearchLoading(false);
      }
    }, 300);
    return () => clearTimeout(handler);
  }, [search, searchUsers, user?.id]);

  // Lock body scroll on mobile when sidebar is expanded/open
  useEffect(() => {
    const isMobile = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    const shouldLock = isOpen && expanded && isMobile;
    if (shouldLock) {
      const originalOverflow = document.body.style.overflow;
      const originalTouchAction = document.body.style.touchAction;
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
      document.body.classList.add('overscroll-none');
      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.touchAction = originalTouchAction;
        document.body.classList.remove('overscroll-none');
      };
    }
  }, [isOpen, expanded]);

  useEffect(() => {
    if (!activeChat) return;
    const { id, type } = activeChat;
    const controller = new AbortController();
    let ignore = false;
    setMessagesLoading(true);
    setDirectMessages([]);
    setGroupMessages([]);

    const loadMessages = async () => {
      try {
        if (type === 'direct') {
          const data = await fetchConversation(
            Number(id),
            undefined,
            controller.signal
          );
          if (!ignore && activeChat?.id === id && activeChat.type === type) {
            setDirectMessages(data.messages);
            setHasMore(data.hasMore);
          }
        } else {
          const data = await fetchGroupMessages(
            id,
            undefined,
            controller.signal
          );
          if (!ignore && activeChat?.id === id && activeChat.type === type) {
            setGroupMessages(data.messages);
            setHasMore(data.hasMore);
          }
        }
      } catch {
        // ignore
      } finally {
        setMessagesLoading(false);
      }
    };

    loadMessages();

    if (type === 'direct') {
      markAsRead('direct', id).catch(() => { });
    } else {
      markAsRead('group', id).catch(() => { });
    }

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [activeChat, fetchConversation, fetchGroupMessages, markAsRead]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !activeChat || activeChat.type !== 'group') return;
    const room = `group-${activeChat.id}`;
    socket.emit('join-room', room);
    return () => {
      socket.emit('leave-room', room);
    };
  }, [activeChat, socketRef]);

  useEffect(() => {
    if (!activeChat) return;
    if (activeChat.type === 'direct') {
      const newMsgs = privateMessages
        .filter(m => m.sender_id === Number(activeChat.id) || m.receiver_id === Number(activeChat.id));
      setDirectMessages(newMsgs);
    } else {
      const newMsgs = messages.filter(m => m.groupId === activeChat.id);
      setGroupMessages(newMsgs);
    }
  }, [activeChat, privateMessages, messages]);

  const handleSendMessage = useCallback(async () => {
    if ((!message.trim() && attachments.length === 0) || !activeChat) return;
    const text = message;
    const files = attachments.map(a => a.file);
    const replyId = replyingTo?.id || undefined;
    setMessage('');
    attachments.forEach(a => URL.revokeObjectURL(a.preview));
    setAttachments([]);
    setReplyingTo(null);
    const target =
      activeChat.type === 'group'
        ? `group-${activeChat.id}`
        : String(activeChat.id);
    try {
      if (activeChat.type === 'direct') {
        await sendDirectMessage(Number(activeChat.id), text, files, replyId);
        if (!conversations.some(c => String(c.id) === activeChat.id)) {
          fetchConversations().catch(() => { });
        }
      } else {
        await sendGroupMessage(activeChat.id, text, files, replyId);
      }
    } catch (err) {
      toast({
        title: 'Message failed',
        description: err instanceof Error ? err.message : 'Could not send message. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setTyping(target, 'stop_typing');
      typingRef.current = false;
    }
  }, [
    message,
    attachments,
    activeChat,
    replyingTo,
    sendDirectMessage,
    sendGroupMessage,
    conversations,
    fetchConversations,
    setTyping
  ]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const value = e.target.value;
      setMessage(value);
      if (!activeChat) return;
      const target =
        activeChat.type === 'group'
          ? `group-${activeChat.id}`
          : String(activeChat.id);
      if (value && !typingRef.current) {
        setTyping(target, 'typing');
        typingRef.current = true;
      } else if (!value && typingRef.current) {
        setTyping(target, 'stop_typing');
        typingRef.current = false;
      }
    },
    [activeChat, setTyping]
  );

  useEffect(() => {
    const currentChat = activeChat;
    return () => {
      if (typingRef.current && currentChat) {
        const target =
          currentChat.type === 'group'
            ? `group-${currentChat.id}`
            : String(currentChat.id);
        setTyping(target, 'stop_typing');
        typingRef.current = false;
      }
    };
  }, [activeChat, setTyping]);

  const handleKeyPress = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleSendMessage();
      }
    },
    [handleSendMessage]
  );

  const handleFileSelect = useCallback(
    (file: File) => {
      const allowed = [
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ];
      if (!allowed.includes(file.type) || file.size > 20 * 1024 * 1024) {
        return;
      }
      const preview = file.type.startsWith('image/')
        ? URL.createObjectURL(file)
        : '';
      setAttachments(prev => [...prev, { file, preview }]);
    },
    [setAttachments]
  );

  const removeAttachment = useCallback(
    (idx: number) => {
      URL.revokeObjectURL(attachments[idx].preview);
      setAttachments(prev => prev.filter((_, i) => i !== idx));
    },
    [attachments]
  );

  const displayMessages =
    activeChat?.type === 'direct' ? directMessages : groupMessages;

  const loadMore = useCallback(() => {
    if (!activeChat || !hasMore) return;
    if (activeChat.type === 'direct') {
      fetchMoreConversation(Number(activeChat.id))
        .then(res => setHasMore(res.hasMore))
        .catch(() => { });
    } else {
      fetchMoreGroupMessages(activeChat.id)
        .then(res => setHasMore(res.hasMore))
        .catch(() => { });
    }
  }, [activeChat, hasMore, fetchMoreConversation, fetchMoreGroupMessages]);

  const sortedConversations = conversations.filter(c =>
    c.title.toLowerCase().includes(search.toLowerCase())
  );

  const filteredSearchResults = searchResults.filter(
    u => String(u.id) !== String(user?.id ?? '') && !conversations.some(c => String(c.id) === String(u.id))
  );

  const handleSelectConversation = useCallback(
    (c: any) => {
      setActiveChat({ type: c.type, id: String(c.id), title: c.title });
    },
    []
  );

  const handlePin = useCallback(
    (
      e: React.MouseEvent,
      c: any
    ) => {
      e.stopPropagation();
      pinConversation(c.type, c.id, Boolean(c.pinned)).catch(() => { });
    },
    [pinConversation]
  );

  const handleStartChat = useCallback(
    async (u: User) => {
      try {
        await fetchConversation(Number(u.id));
        setActiveChat({ type: 'direct', id: String(u.id), title: u.name });
        setSearch('');
      } catch {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Failed to start chat'
        });
      }
    },
    [fetchConversation, toast]
  );

  const handleGroupCreate = useCallback(async () => {
    if (!newGroupName.trim() || creatingGroup) return;
    setCreatingGroup(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token = localStorage.getItem('token');
      const resp = await fetch(`${apiBase}/groups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ name: newGroupName.trim(), type: 'custom' }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || err.message || 'Failed to create group');
      }
      const res = await resp.json();
      setIsGroupDialogOpen(false);
      setNewGroupName('');
      await fetchGroups();
      await fetchConversations();
      if (res?.id) {
        setActiveChat({ type: 'group', id: String(res.id), title: res.name || newGroupName.trim() });
      }
    } catch (err) {
      toast({
        title: 'Failed to create group',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setCreatingGroup(false);
    }
  }, [newGroupName, creatingGroup, fetchGroups, fetchConversations, toast]);

  return (
    <>
      <Dialog open={isGroupDialogOpen} onOpenChange={(open) => { setIsGroupDialogOpen(open); if (!open) setNewGroupName(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Group</DialogTitle>
            <DialogDescription>
              Enter a name for your new chat group.
            </DialogDescription>
          </DialogHeader>
          <input
            type="text"
            placeholder="Group name"
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-chat"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleGroupCreate(); }}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsGroupDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleGroupCreate}
              disabled={!newGroupName.trim() || creatingGroup}
              className="bg-chat hover:bg-chat-hover text-white"
            >
              {creatingGroup ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div
        className={`fixed right-0 top-0 h-full border-l z-30 transition-[width] duration-300 bg-chat-soft ${isOpen ? (expanded ? 'w-full sm:w-80' : 'w-16') : 'w-0'}`}
        onMouseEnter={() => isOpen && onExpandedChange(true)}
        onMouseLeave={() => isOpen && onExpandedChange(false)}
      >
        {isOpen && expanded ? (
          <div className="h-full w-full flex flex-col">
            {!activeChat ? (
              // @ts-ignore - relax prop types at the call site to avoid cross-type Conversation conflicts
              <ConversationList
                search={search}
                onSearchChange={setSearch}
                searchResults={filteredSearchResults as any}
                searchLoading={searchLoading}
                conversations={sortedConversations as any}
                onSelectConversation={handleSelectConversation as any}
                onPin={handlePin as any}
                onlineUsers={onlineUsers}
                onStartChat={handleStartChat}
                onNewChat={() => setIsGroupDialogOpen(true)}
                activeId={activeChat ? `${activeChat.type}-${activeChat.id}` : undefined}
                filter={filter}
                onFilterChange={setFilter}
                onClose={onToggle} // <-- add this line
              />
            ) : (
              <ChatWindow
                activeChat={activeChat}
                messages={displayMessages}
                currentUserId={user?.id}
                typingUsers={typingUsers}
                loading={messagesLoading}
                hasMore={hasMore}
                loadMore={loadMore}
                message={message}
                setMessage={setMessage}
                onMessageChange={handleInputChange}
                onKeyPress={handleKeyPress}
                onSend={handleSendMessage}
                attachments={attachments}
                onFileSelect={handleFileSelect}
                onRemoveAttachment={removeAttachment}
                onEmojiSelect={(e) => setMessage(prev => prev + e)}
                onBack={() => { setActiveChat(null); setReplyingTo(null); }}
                onClose={onToggle}
                onOpenGroupDialog={() => setIsGroupDialogOpen(true)}
                replyingTo={replyingTo}
                onSetReplyingTo={setReplyingTo}
              />
            )}
          </div>
        ) : isOpen ? (
          <div className="flex flex-col items-center py-4 space-y-4">
            <Button variant="ghost" size="icon" onClick={onToggle} className="bg-chat hover:bg-chat-hover text-white">
              <MessageSquare className="h-5 w-5" />
            </Button>
            {conversations.slice(0, 10).map(c => (
              <ConversationButton
                key={`${c.type}-${c.id}`}
                convo={c}
                onClick={() => {
                  setActiveChat({ type: c.type, id: String(c.id), title: c.title });
                  onExpandedChange(true);
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
};

export default ChatSidebar;
