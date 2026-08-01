import React, { useRef, useContext, useState, useEffect } from 'react';
import { ChatMessage, PrivateMessage } from '@/types';
import { Check, CheckCheck, Download, CheckSquare, Square, RotateCcw } from 'lucide-react';
import { formatISTTime } from '@/utils/date';
import ChatContext from '@/contexts/ChatContext';
import { motion } from 'motion/react';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

const URL_REGEX = /https?:\/\/[^\s<>"')\]]{1,2048}/g;

function renderContentWithLinks(text: string, isOwn: boolean) {
  if (!text) return null;
  const parts: (string | React.ReactElement)[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(URL_REGEX.source, 'g');
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const url = match[0];
    parts.push(
      <a
        key={match.index}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`underline break-all ${isOwn ? 'text-blue-200 hover:text-blue-100' : 'text-blue-600 hover:text-blue-800'}`}
        onClick={e => e.stopPropagation()}
      >
        {url}
      </a>
    );
    lastIndex = match.index + url.length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : text;
}

interface MessageItemProps {
  message: PrivateMessage | ChatMessage;
  isGroup?: boolean;
  currentUserId?: number;
  onHold?: (msg: PrivateMessage | ChatMessage) => void;
  selected?: boolean;
  isMultiSelectMode?: boolean;
  isSelectedForDelete?: boolean;
  onSelect?: (messageId: string) => void;
  onDeselect?: () => void;
}

// Deterministic color for group bubbles based on user id or name
function getUserBubbleColor(userId: number | string | undefined) {
  // WhatsApp-like pastel palette
  const palette = [
    'bg-blue-100 text-blue-900',
    'bg-green-100 text-green-900',
    'bg-purple-100 text-purple-900',
    'bg-yellow-100 text-yellow-900',
    'bg-pink-100 text-pink-900',
    'bg-orange-100 text-orange-900',
    'bg-teal-100 text-teal-900',
    'bg-indigo-100 text-indigo-900',
  ];
  if (!userId) return palette[0];
  let hash = 0;
  const str = String(userId);
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}

const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isGroup,
  currentUserId,
  onHold,
  selected,
  isMultiSelectMode,
  isSelectedForDelete,
  onSelect,
  onDeselect,
}) => {
  const chat = useContext(ChatContext);
  const [showQuickReact, setShowQuickReact] = useState(false);

  // Dismiss quick-react bar when selection changes
  useEffect(() => {
    if (!selected) setShowQuickReact(false);
  }, [selected]);

  // Sender check
  const isOwn =
    'sender_id' in message
      ? message.sender_id === currentUserId
      : message.senderId === currentUserId;

  // Sender info
  const senderName =
    'sender_name' in message ? message.sender_name : message.senderName;
  const senderId =
    'sender_id' in message ? message.sender_id : message.senderId;

  // Base bubble styling. Limit width to 80% of the container to prevent overflow.
  const hasAttachments = message.attachments && message.attachments.length > 0;
  const bubbleBaseClass =
    "whitespace-pre-wrap px-3 pt-2 pb-5 rounded-2xl shadow-sm max-w-[80%] min-w-[5rem] break-words break-all relative after:absolute after:-bottom-1 after:w-0 after:h-0";
  const orientationClass = hasAttachments || (isGroup && !isOwn)
    ? `flex flex-col ${isOwn ? 'items-end' : 'items-start'}`
    : 'inline-flex items-end';
  const bubbleClass = `${orientationClass} ${bubbleBaseClass}`;
  let bubbleColor = '';
  let nameTextColor = '';
  if (isOwn) {
    // Maroon/reddish for sender
    bubbleColor = 'bg-chat text-white'; // WhatsApp's maroon theme
  } else {
    // Uniform bubble color for incoming messages
    bubbleColor = 'bg-white text-gray-900 border border-gray-200';
    if (isGroup) {
      const userColors = getUserBubbleColor(senderId);
      nameTextColor =
        userColors.split(' ').find((cls) => cls.startsWith('text-')) || '';
    }
  }

  // Timestamp
  const timeValue = message.timestamp;
  const timeStr = formatISTTime(timeValue, { hour: '2-digit', minute: '2-digit' }).replace(/^0/, '');

  // Touch/hold logic
  const timer = useRef<NodeJS.Timeout | null>(null);
  const handleContext = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowQuickReact(prev => !prev);
    onHold?.(message);
  };
  const handleTouchStart = () => {
    timer.current = setTimeout(() => {
      setShowQuickReact(prev => !prev);
      onHold?.(message);
    }, 600);
  };
  const handleTouchEnd = () => {
    if (timer.current) clearTimeout(timer.current);
  };

  // Tail class
  const tailClass = isOwn
    ? 'after:right-[-8px] after:border-l-chat after:border-l-[8px] after:border-y-transparent after:border-y-[6px]'
    : 'after:left-[-8px] after:border-r-white after:border-r-[8px] after:border-y-transparent after:border-y-[6px]';

  // Alignment handled by flex container

  const isEdited = 'edited_at' in message && message.edited_at;

  return (
    // Outer wrapper intentionally has no horizontal padding so bubbles touch window edges
    <motion.div
      initial={{ opacity: 0, x: isOwn ? 20 : -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={`flex flex-col w-full mb-1 ${selected ? 'bg-green-100/40' : ''} ${isSelectedForDelete ? 'bg-red-100/40' : ''}`}
      role="article"
      tabIndex={0}
      aria-label={`Message from ${senderName} at ${timeStr}`}
      onContextMenu={handleContext}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (isMultiSelectMode && onSelect && isOwn) {
            onSelect(message.id);
          } else {
            setShowQuickReact(prev => !prev);
            onHold?.(message);
          }
        }
      }}
      onClick={() => {
        if (isMultiSelectMode && onSelect && isOwn) {
          onSelect(message.id);
        }
      }}
    >
      {/* Message bubble */}
      <div className={`w-full flex items-start gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
        {/* Checkbox for multi-select mode (only show for own messages) */}
        {isMultiSelectMode && isOwn && (
          <div className={`mt-2 ${isOwn ? 'order-2' : 'order-1'}`}>
            {isSelectedForDelete ? (
              <CheckSquare className="h-5 w-5 text-red-600" />
            ) : (
              <Square className="h-5 w-5 text-gray-400" />
            )}
          </div>
        )}
        <div
          className={`${bubbleClass} ${bubbleColor} ${tailClass} ${
            isOwn ? 'pr-12' : ''
          } ${selected ? 'ring-2 ring-green-400' : ''} ${isSelectedForDelete ? 'ring-2 ring-red-400' : ''} ${isOwn ? 'order-1' : 'order-2'}`}
        >
          {isGroup && !isOwn && (
            <span
              className={`text-xs font-semibold ${nameTextColor} mb-1`}
            >
              {senderName}
            </span>
          )}
          {message.replyTo && (
            <div className={`rounded-md px-2 py-1 mb-1 border-l-2 text-xs max-w-full ${
              isOwn
                ? 'bg-chat/80 border-white/40 text-white/80'
                : 'bg-gray-100 border-chat text-gray-600'
            }`}>
              <div className={`font-semibold truncate ${isOwn ? 'text-white/90' : 'text-chat'}`}>
                {message.replyTo.senderId === currentUserId ? 'You' : message.replyTo.senderName}
              </div>
              <div className="truncate">
                {message.replyTo.content || 'Attachment'}
              </div>
            </div>
          )}
          {message.content && (
            <span className="flex-1">{renderContentWithLinks(message.content, isOwn)}</span>
          )}
          {message.attachments?.map((att, index) => {
            const downloadHref = att.downloadUrl ?? att.url;
            const uploading = att.progress !== undefined && att.progress < 100;
            return att.type === 'image' ? (
              <div key={index} className="relative mt-2 group">
                {att.url ? (
                  <img
                    src={att.url}
                    alt={att.name}
                    className="rounded-md max-w-[200px]"
                  />
                ) : (
                  <div className="w-[200px] h-[120px] rounded-md bg-gray-200 flex items-center justify-center text-xs text-gray-500">
                    {att.name}
                  </div>
                )}
                {uploading && (
                  <div className="absolute inset-0 bg-black/50 rounded-md flex flex-col items-center justify-center">
                    <span className="text-white text-sm font-medium">{att.progress}%</span>
                    <div className="w-3/4 h-1 bg-white/30 rounded mt-1">
                      <div className="h-full bg-white rounded" style={{ width: `${att.progress}%` }} />
                    </div>
                  </div>
                )}
                {!uploading && att.url && (
                  <a
                    href={downloadHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="absolute top-2 right-2 bg-black/70 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
                    aria-label={`Download ${att.name}`}
                  >
                    <Download className="h-4 w-4" />
                  </a>
                )}
              </div>
            ) : (
              <div key={index} className="mt-2 flex items-center gap-2 text-sm">
                <span className="break-all flex-1">
                  {!uploading && att.url ? (
                    <a href={downloadHref} target="_blank" rel="noopener noreferrer" className="underline">
                      {att.name}
                    </a>
                  ) : (
                    <span className="text-gray-400">{att.name}</span>
                  )}
                </span>
                {uploading ? (
                  <span className="text-xs text-gray-400">{att.progress}%</span>
                ) : (
                  <a
                    href={downloadHref}
                    download
                    className="text-xs font-medium text-chat border border-chat/40 rounded px-2 py-1 hover:bg-chat hover:text-white transition"
                  >
                    Download
                  </a>
                )}
              </div>
            );
          })}
          <span
            className={`absolute bottom-1 right-2 flex items-end text-[10px] ${
              isOwn ? 'text-gray-200' : 'text-gray-500'
            }`}
          >
            {timeStr}
            {isOwn && (
              message.status === 'failed' ? (
                <button
                  onClick={(e) => { e.stopPropagation(); chat?.retryMessage(message); }}
                  className="ml-1 text-red-400 hover:text-red-300 flex items-center gap-0.5"
                  title="Retry"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              ) : message.status === 'read' ? (
                <CheckCheck className="w-3 h-3 ml-1 text-blue-500" />
              ) : message.status === 'delivered' ? (
                <CheckCheck className="w-3 h-3 ml-1 text-gray-400" />
              ) : message.status === 'sent' ? (
                <Check className="w-3 h-3 ml-1 text-gray-400" />
              ) : null
            )}
          </span>
        </div>
      </div>
      {/* Quick-react emoji bar */}
      {showQuickReact && (
        <div className={`w-full flex ${isOwn ? 'justify-end' : 'justify-start'} px-1`}>
          <div className="flex gap-1 bg-white border border-gray-200 rounded-full shadow-md px-2 py-1 mt-0.5">
            {QUICK_EMOJIS.map(emoji => (
              <button
                key={emoji}
                className="text-base hover:scale-125 transition-transform px-0.5"
                onClick={(e) => {
                  e.stopPropagation();
                  chat?.toggleReaction(message, emoji);
                  setShowQuickReact(false);
                  onDeselect?.();
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Reaction pills */}
      {message.reactions && message.reactions.length > 0 && (
        <div className={`w-full flex ${isOwn ? 'justify-end' : 'justify-start'} px-1 -mt-0.5`}>
          <div className="flex flex-wrap gap-1">
            {message.reactions.map(r => (
              <button
                key={r.emoji}
                className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs border transition-colors ${
                  r.reacted
                    ? 'border-chat bg-red-50 text-chat'
                    : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  chat?.toggleReaction(message, r.emoji);
                }}
              >
                <span>{r.emoji}</span>
                <span className="text-[10px] font-medium">{r.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {isEdited && (
        <div className={`w-full flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
          <div className="pl-2 pt-1 text-[11px] italic text-gray-400 text-left">
            edited
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default MessageItem;

