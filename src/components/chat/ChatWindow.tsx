import React, { useMemo, useState, useContext, useRef, useEffect, useCallback } from 'react';
import { CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import { ArrowLeft, Loader2, Send, Pencil, Trash2, X, Users, CheckSquare, Square, MessageCircle, Reply } from 'lucide-react';
import EmojiPicker from './EmojiPicker';
import FileUpload from './FileUpload';
import MessageItem from './MessageItem';
import AttachmentPreview from './AttachmentPreview';
import { ChatMessage, PrivateMessage, ReplyTo } from '@/types';
import { formatIST } from '@/utils/date';
import ChatContext from '@/contexts/ChatContext';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getProfileImageSrc } from '@/lib/profileImage';
import { useIsMobile } from '@/hooks/use-mobile';

type Message = ChatMessage | PrivateMessage;

interface ChatWindowProps {
  activeChat: { type: 'direct' | 'group'; id: string; title: string };
  messages: (PrivateMessage | ChatMessage)[];
  currentUserId?: number;
  typingUsers: Set<number>;
  loading: boolean;
  hasMore: boolean;
  loadMore: () => void;
  message: string;
  setMessage: (msg: string) => void;
  onMessageChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyPress: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => Promise<void>;
  attachments: { file: File; preview: string }[];
  onFileSelect: (file: File, type?: 'image' | 'document') => void;
  onRemoveAttachment: (idx: number) => void;
  onEmojiSelect: (emoji: string) => void;
  onBack: () => void;
  onClose: () => void;
  onOpenGroupDialog: () => void;
  replyingTo?: (ChatMessage | PrivateMessage) | null;
  onSetReplyingTo?: (msg: (ChatMessage | PrivateMessage) | null) => void;
}

type GroupedItem =
  | { type: 'date'; date: string }
  | { type: 'message'; message: PrivateMessage | ChatMessage };

const ChatWindow: React.FC<ChatWindowProps> = ({
  activeChat,
  messages,
  currentUserId,
  typingUsers,
  loading,
  hasMore,
  loadMore,
  message,
  setMessage,
  onMessageChange,
  onKeyPress,
  onSend,
  attachments,
  onFileSelect,
  onRemoveAttachment,
  onEmojiSelect,
  onBack,
  onClose: _onClose,
  onOpenGroupDialog: _onOpenGroupDialog,
  replyingTo,
  onSetReplyingTo,
}) => {
  const chat = useContext(ChatContext);
  const [selectedMsg, setSelectedMsg] =
    useState<ChatMessage | PrivateMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [selectedMessages, setSelectedMessages] = useState<Set<string>>(new Set());
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const prevMessagesLength = useRef<number>(0);
  const lastMessageId = useRef<string | number>('');
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const isMobile = useIsMobile();

  // Check if user is at bottom
  const handleAtBottomStateChange = useCallback((atBottom: boolean) => {
    setIsAtBottom(atBottom);
    setAutoScroll(atBottom);
  }, []);

  useEffect(() => {
    if (activeChat.type === 'group') {
      chat?.fetchGroupMembers(activeChat.id);
    }
    // Auto-focus textarea when a chat is opened
    setTimeout(() => textareaRef.current?.focus(), 100);
  }, [activeChat.id, activeChat.type, chat]);

  useEffect(() => {
    if (textareaRef.current) {
      const el = textareaRef.current;
      el.style.height = 'auto';
      const lineHeight = parseInt(getComputedStyle(el).lineHeight || '20');
      const maxHeight = lineHeight * 5;
      el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px';
    }
  }, [message]);

  // Auto-scroll logic for new messages (WhatsApp-like behavior)
  useEffect(() => {
    const currentMessagesLength = messages.length;
    
    if (currentMessagesLength === 0) {
      prevMessagesLength.current = 0;
      return;
    }

    const lastMessage = messages[messages.length - 1];
    const currentLastMessageId = lastMessage ? 
      (activeChat.type === 'direct' 
        ? (lastMessage as PrivateMessage).id 
        : (lastMessage as ChatMessage).id) : '';

    // If this is a new message (not just a rerender)
    if (currentMessagesLength > prevMessagesLength.current && 
        currentLastMessageId !== lastMessageId.current) {
      
      const isOwnMessage = lastMessage ? 
        (activeChat.type === 'direct' 
          ? (lastMessage as PrivateMessage).sender_id === currentUserId
          : (lastMessage as ChatMessage).senderId === currentUserId) 
        : false;

      // Announce new messages from others for screen readers
      if (!isOwnMessage && lastMessage) {
        const sName = 'sender_name' in lastMessage ? lastMessage.sender_name : (lastMessage as ChatMessage).senderName;
        const preview = lastMessage.content?.slice(0, 60) || 'Attachment';
        setSrAnnouncement(`New message from ${sName}: ${preview}`);
      }

      // Auto-scroll if:
      // 1. User sent the message (always scroll for own messages)
      // 2. User is already at the bottom (scroll for received messages only if at bottom)
      if (isOwnMessage || (autoScroll && isAtBottom)) {
        setTimeout(() => {
          scrollToBottom();
        }, 100); // Small delay to ensure DOM is updated
      }
    }

    prevMessagesLength.current = currentMessagesLength;
    lastMessageId.current = currentLastMessageId;
  }, [messages, currentUserId, activeChat.type, autoScroll, isAtBottom]);

  const groupedItems = useMemo<GroupedItem[]>(() => {
    const items: GroupedItem[] = [];
    let lastDate = '';
    messages
      .filter(m => m.content || m.attachments?.length)
      .forEach(msg => {
        const timestamp = msg.timestamp;
        const dateStr = formatIST(timestamp, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });
        if (dateStr !== lastDate) {
          items.push({ type: 'date', date: dateStr });
          lastDate = dateStr;
        }
        items.push({ type: 'message', message: msg });
      });
    return items;
  }, [messages, activeChat]);

  // Scroll to bottom function - defined after groupedItems
  const scrollToBottom = useCallback(() => {
    if (virtuosoRef.current) {
      virtuosoRef.current.scrollToIndex({
        index: Math.max(groupedItems.length - 1, 0),
        behavior: 'smooth'
      });
    }
  }, [groupedItems.length]);

  const isTyping =
    activeChat.type === 'direct' && typingUsers.has(Number(activeChat.id));

  const convo = chat?.conversations.find(
    c => c.id === activeChat.id && c.type === activeChat.type
  );
  const avatarSrc = getProfileImageSrc(convo?.avatar);
  const memberNames =
    activeChat.type === 'group'
      ? chat?.groupMembers[activeChat.id]?.map(u => u.name) ?? []
      : [];
  const statusText =
    activeChat.type === 'direct'
      ? isTyping
        ? 'Typing...'
        : chat?.onlineUsers.has(Number(activeChat.id))
          ? 'Online'
          : 'Offline'
      : memberNames.length
        ? (() => {
            const names = memberNames.slice(0, 3).join(', ');
            const remaining = memberNames.length - 3;
            return remaining > 0 ? `${names} +${remaining}` : names;
          })()
        : 'Group chat';

  const handleHold = (m: PrivateMessage | ChatMessage) => {
    setSelectedMsg(prev => (prev?.id === m.id ? null : m));
  };

  const handleMessageSelect = (messageId: string) => {
    if (isMultiSelectMode) {
      setSelectedMessages(prev => {
        const newSet = new Set(prev);
        if (newSet.has(messageId)) {
          newSet.delete(messageId);
        } else {
          newSet.add(messageId);
        }
        return newSet;
      });
    } else {
      // Enter multi-select mode
      setIsMultiSelectMode(true);
      setSelectedMessages(new Set([messageId]));
    }
  };

  const handleDelete = async () => {
    if (selectedMsg) {
      try {
        await chat?.deleteMessage(selectedMsg);
      } catch {
        toast.error('Failed to delete message');
      }
      setSelectedMsg(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedMessages.size === 0) return;
    
    const messagesToDelete = messages.filter(msg => 
      selectedMessages.has(msg.id) && 
      (activeChat.type === 'direct' 
        ? (msg as PrivateMessage).sender_id === currentUserId
        : (msg as ChatMessage).senderId === currentUserId)
    );

    try {
      await Promise.all(messagesToDelete.map(msg => chat?.deleteMessage(msg)));
      setSelectedMessages(new Set());
      setIsMultiSelectMode(false);
    } catch (error) {
      console.error('Failed to delete messages:', error);
    }
  };

  const handleSelectAll = () => {
    const userMessages = messages.filter(msg =>
      activeChat.type === 'direct'
        ? (msg as PrivateMessage).sender_id === currentUserId
        : (msg as ChatMessage).senderId === currentUserId
    );
    setSelectedMessages(new Set(userMessages.map(msg => msg.id)));
  };

  const handleClearSelection = () => {
    setSelectedMessages(new Set());
    setIsMultiSelectMode(false);
  };


  const handleSend = async () => {
    if (editingMsg) {
      try {
        await chat?.updateMessage(editingMsg, message);
      } catch {
        toast.error('Failed to edit message');
      }
      setEditingMsg(null);
      setSelectedMsg(null);
    } else {
      // Ensure we're ready to auto-scroll for sent messages
      setAutoScroll(true);
      setIsAtBottom(true);
      await onSend();
    }
    setMessage('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyPress(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onMessageChange(e);
  };

  const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    el.style.height = 'auto';
    const lineHeight = parseInt(getComputedStyle(el).lineHeight || '20');
    const maxHeight = lineHeight * 5;
    el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px';
  };

  return (
    <>
      {/* Screen reader announcement for new messages */}
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {srAnnouncement}
      </div>
      <CardHeader className="h-16 px-4 py-0 flex flex-row items-center justify-between border-b bg-chat space-y-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (editingMsg) {
                setEditingMsg(null);
                setSelectedMsg(null);
                setMessage('');
              } else if (selectedMsg) {
                setSelectedMsg(null);
              } else {
                onBack();
              }
            }}
            className="text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Avatar className="h-9 w-9">
            {avatarSrc && <AvatarImage src={avatarSrc} alt={activeChat.title} />}
            <AvatarFallback className="bg-primary text-primary-foreground">
              {activeChat.type === 'group' ? <MessageCircle className="h-4 w-4" /> : activeChat.title.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col leading-none">
            <CardTitle className="text-sm font-semibold text-white">{activeChat.title}</CardTitle>
            <span className="text-xs text-white/80">{statusText}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isMultiSelectMode ? (
            <>
              <span className="text-xs text-white/80 mr-2">
                {selectedMessages.size} selected
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleSelectAll}
                className="text-white"
                title="Select All"
              >
                <CheckSquare className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleBulkDelete}
                className="text-white"
                disabled={selectedMessages.size === 0}
                title="Delete Selected"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClearSelection}
                className="text-white"
                title="Cancel Selection"
              >
                <X className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              {selectedMsg && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    const senderName = 'sender_name' in selectedMsg ? selectedMsg.sender_name : selectedMsg.senderName;
                    onSetReplyingTo?.({
                      ...selectedMsg,
                    });
                    setSelectedMsg(null);
                    textareaRef.current?.focus();
                  }}
                  className="text-white"
                  title="Reply"
                >
                  <Reply className="h-5 w-5" />
                </Button>
              )}
              {selectedMsg && (
                (
                  'sender_id' in selectedMsg
                    ? selectedMsg.sender_id
                    : selectedMsg.senderId
                ) === currentUserId && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEditingMsg(selectedMsg);
                      setMessage(selectedMsg.content);
                      textareaRef.current?.focus();
                    }}
                    className="text-white"
                  >
                    <Pencil className="h-5 w-5" />
                  </Button>
                )
              )}
              {selectedMsg && (
                (
                  'sender_id' in selectedMsg
                    ? selectedMsg.sender_id
                    : selectedMsg.senderId
                ) === currentUserId && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleDelete}
                    className="text-white"
                  >
                    <Trash2 className="h-5 w-5" />
                  </Button>
                )
              )}
              {isMobile && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={_onClose}
                  className="text-white"
                >
                  <X className="h-5 w-5 text-white" />
                </Button>
              )}
            </>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 p-0 flex flex-col chat-bg-whatsapp min-h-0">
        {(chat?.socketStatus === 'reconnecting' || chat?.socketStatus === 'disconnected') && (
          <div className="px-4 py-1.5 text-center text-xs font-medium bg-yellow-100 text-yellow-800 border-b border-yellow-200">
            {chat?.socketStatus === 'reconnecting'
              ? 'Reconnecting...'
              : 'Connection lost. Waiting to reconnect...'}
          </div>
        )}
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <>
            <Virtuoso
              ref={virtuosoRef}
              data={groupedItems}
              startReached={() => hasMore && loadMore()}
              followOutput={false}
              initialTopMostItemIndex={Math.max(groupedItems.length - 1, 0)}
              atBottomStateChange={handleAtBottomStateChange}
              className="flex-1 px-0 py-3 overflow-x-hidden"
              role="log"
              aria-label="Chat messages"
              itemContent={(index, item) => {
                if (item.type === 'date') {
                  return (
                    <div className="text-center text-xs text-muted-foreground my-2">
                      {item.date}
                    </div>
                  );
                }
                return (
                  <MessageItem
                    message={item.message}
                    isGroup={activeChat.type !== 'direct'}
                    currentUserId={currentUserId}
                    onHold={handleHold}
                    selected={selectedMsg?.id === item.message.id}
                    isMultiSelectMode={isMultiSelectMode}
                    isSelectedForDelete={selectedMessages.has(item.message.id)}
                    onSelect={handleMessageSelect}
                    onDeselect={() => setSelectedMsg(null)}
                  />
                );
              }}
            />
            {isTyping && (
              <div className="px-4 py-2 text-xs text-muted-foreground">
                User is typing…
              </div>
            )}
          </>
        )}
      </CardContent>
      <div className="border-t bg-chat-input px-4 py-3 flex-shrink-0">
        {editingMsg && (
          <div className="flex items-center justify-between bg-chat-muted text-xs px-2 py-1 rounded mb-2">
            <span>Editing message</span>
            <button
              onClick={() => {
                setEditingMsg(null);
                setSelectedMsg(null);
                setMessage('');
              }}
              className="text-xs"
            >
              ✕
            </button>
          </div>
        )}
        {replyingTo && !editingMsg && (
          <div className="flex items-center gap-2 bg-chat-muted text-xs px-2 py-1.5 rounded mb-2 border-l-2 border-chat">
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-chat">
                {'sender_name' in replyingTo ? replyingTo.sender_name : replyingTo.senderName}
              </div>
              <div className="truncate text-gray-500">
                {replyingTo.content?.slice(0, 80) || 'Attachment'}
              </div>
            </div>
            <button
              onClick={() => onSetReplyingTo?.(null)}
              className="text-gray-400 hover:text-gray-600 flex-shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {attachments.map((att, idx) => (
              <AttachmentPreview
                key={idx}
                preview={att.preview}
                filename={att.file.name}
                type={att.file.type.startsWith('image/') ? 'image' : 'file'}
                onRemove={() => onRemoveAttachment(idx)}
              />
            ))}
          </div>
        )}
        {message.length > 4500 && (
          <div className={`text-right text-xs px-2 pb-1 ${message.length > 4900 ? 'text-red-500 font-medium' : 'text-gray-400'}`}>
            {message.length} / 5000
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-chat-muted rounded-full px-2 flex-1">
            <EmojiPicker onEmojiSelect={onEmojiSelect} />
            <FileUpload onFileSelect={onFileSelect} disabled={false} />
            <textarea
              ref={textareaRef}
              rows={1}
              value={message}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onInput={handleInput}
              placeholder={`Message ${activeChat.title}...`}
              className="flex-1 bg-transparent resize-none border-none focus:outline-none focus:ring-0 text-gray-900 max-h-[7.5rem] overflow-y-auto"
            />
          </div>
          <Button
            onClick={handleSend}
            disabled={!message.trim() && attachments.length === 0}
            className={`text-white rounded-full h-10 w-10 flex items-center justify-center flex-shrink-0 ${
              chat?.socketStatus === 'disconnected' || chat?.socketStatus === 'reconnecting'
                ? 'bg-yellow-600 hover:bg-yellow-700'
                : 'bg-chat hover:bg-chat-hover'
            }`}
            title={chat?.socketStatus === 'disconnected' || chat?.socketStatus === 'reconnecting' ? 'Sending while offline — message will be delivered when connection restores' : undefined}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </>
  );
};

export default ChatWindow;

