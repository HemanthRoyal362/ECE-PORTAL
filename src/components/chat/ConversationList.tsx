import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageSquare, Search, X, Loader2, CheckCheck, Pin, Users, UserPlus, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { User } from '@/types';
import { formatIST } from '@/utils/date';
import { useProfileImageSrc } from '@/hooks/useProfileImageSrc';
import { cn } from '@/lib/utils';
import { useChat, SearchResult } from '@/contexts/ChatContext';

interface Conversation {
  id: string;
  title: string;
  avatar?: string | null;
  lastMessage?: string;
  lastActivity?: string | null;
  unreadCount?: number;
  type: 'direct' | 'group';
  pinned?: boolean;
  isOwn?: boolean;
  read?: boolean;
}

interface ConversationListProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchResults: User[];
  searchLoading: boolean;
  conversations: Conversation[];
  onSelectConversation: (c: Conversation) => void;
  onPin: (e: React.MouseEvent, c: Conversation) => void;
  onlineUsers: Set<number>;
  onStartChat: (user: User) => void;
  onNewChat: () => void;
  activeId?: string;
  filter: 'all' | 'dms' | 'groups';
  onFilterChange: (f: 'all' | 'dms' | 'groups') => void;
  onClose?: () => void; // <-- add this
}
const formatTime = (timestamp: string | null | undefined) =>
  timestamp
    ? formatIST(timestamp, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    : '';

const SearchResultItem: React.FC<{ user: User; onClick: () => void }> = ({ user, onClick }) => {
  const src = useProfileImageSrc(user.profileImage);
  return (
    <div
      className="flex items-center gap-2 px-4 py-2 hover:bg-[#f5e6e9] cursor-pointer transition"
      onClick={onClick}
      style={{ borderRadius: 12 }}
    >
      <Avatar className="h-10 w-10">
        {src && <AvatarImage src={src} alt={user.name} />}
        <AvatarFallback className="bg-chat text-white font-medium">
          {user.name.charAt(0)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 overflow-hidden">
        <p className="text-sm font-medium truncate">{user.name}</p>
      </div>
    </div>
  );
};

// Utility to truncate message
function truncateMessage(msg: string, max = 32) {
  if (!msg) return '';
  return msg.length > max ? msg.slice(0, max - 1) + '…' : msg;
}

const ConversationRow: React.FC<{
  conversation: Conversation;
  onSelect: (c: Conversation) => void;
  onPin: (e: React.MouseEvent, c: Conversation) => void;
  onlineUsers: Set<number>;
  active?: boolean;
}> = ({ conversation, onSelect, onPin, onlineUsers, active }) => {
  const src = useProfileImageSrc(conversation.avatar || undefined);
  const [showMenu, setShowMenu] = useState(false);
  const holdTimer = useRef<NodeJS.Timeout | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showMenu) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('touchstart', handler);
    };
  }, [showMenu]);

  return (
    <div
      key={`${conversation.type}-${conversation.id}`}
      className={cn(
        'flex items-center gap-3 px-3 py-2 hover:bg-gray-100 relative',
        active && 'bg-gray-200'
      )}
      onClick={() => { if (!showMenu) onSelect(conversation); }}
      onContextMenu={(e) => { e.preventDefault(); setShowMenu(true); }}
      onTouchStart={() => { holdTimer.current = setTimeout(() => setShowMenu(true), 600); }}
      onTouchEnd={() => { if (holdTimer.current) clearTimeout(holdTimer.current); }}
    >
      {showMenu && (
        <div
          ref={menuRef}
          className="absolute right-2 top-1 z-10 bg-white rounded-md shadow-lg border py-1 text-sm min-w-[120px]"
        >
          <button
            className="w-full px-3 py-1.5 text-left hover:bg-gray-100 flex items-center gap-2"
            onClick={(e) => { e.stopPropagation(); onPin(e, conversation); setShowMenu(false); }}
          >
            <Pin className="h-3.5 w-3.5" />
            {conversation.pinned ? 'Unpin' : 'Pin'}
          </button>
        </div>
      )}
      <div className="relative">
        <Avatar className="h-12 w-12">
          {src && <AvatarImage src={src} alt={conversation.title} />}
          <AvatarFallback className="bg-chat text-white font-medium">
            {conversation.type === 'group' ? <MessageCircle className="h-5 w-5" /> : conversation.title.charAt(0)}
          </AvatarFallback>
        </Avatar>
        {conversation.type === 'direct' && onlineUsers.has(Number(conversation.id)) && (
          <span className="absolute bottom-0 right-0 block w-3 h-3 bg-green-500 border-2 border-white rounded-full" />
        )}
      </div>
      <div className="flex flex-col flex-1 overflow-hidden text-left">
        <p className="text-sm font-semibold truncate text-chat">
          {conversation.title}
        </p>
        <p className="text-xs text-gray-500 flex items-center truncate">
          {conversation.pinned && (
            <Pin className="h-4 w-4 text-gray-400 mr-1" />
          )}
          {conversation.lastMessage && conversation.isOwn && (
            <CheckCheck
              className={cn(
                'h-4 w-4 mr-1',
                conversation.read ? 'text-blue-500' : 'text-gray-400'
              )}
            />
          )}
          <span className="truncate">
            {truncateMessage(conversation.lastMessage || '')}
          </span>
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs text-gray-400">
          {formatTime(conversation.lastActivity || null)}
        </span>
        {conversation.unreadCount > 0 && (
          <span className="bg-chat text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
            {conversation.unreadCount}
          </span>
        )}
      </div>
    </div>
  );
};

const ConversationList: React.FC<ConversationListProps> = ({
  search,
  onSearchChange,
  searchResults,
  searchLoading,
  conversations,
  onSelectConversation,
  onPin,
  onlineUsers,
  onStartChat,
  onNewChat,
  activeId,
  filter,
  onFilterChange,
  onClose,
}) => {
  const [showSearch, setShowSearch] = useState(false);
  const [msgResults, setMsgResults] = useState<SearchResult[]>([]);
  const [msgSearching, setMsgSearching] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { searchMessages } = useChat();

  useEffect(() => {
    if (!search.trim() || search.trim().length < 2) {
      setMsgResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setMsgSearching(true);
      try {
        const results = await searchMessages(search);
        setMsgResults(results);
      } catch {
        setMsgResults([]);
      } finally {
        setMsgSearching(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [search, searchMessages]);

  const handleClose = () => {
    if (onClose) {
      onClose(); // Close the sidebar (mobile)
      return;
    }
    // fallback: navigate away
    const dashboardRoutes: Record<string, string> = {
      admin: '/dashboard',
      hod: '/dashboard/hod',
      professor: '/dashboard/professor',
      student: '/dashboard/student',
      alumni: '/dashboard/alumni'
    };
    const role = user?.role || '';
    navigate(dashboardRoutes[role] || '/dashboard');
  };

  const toggleSearch = () => {
    setShowSearch(prev => {
      if (prev) onSearchChange('');
      return !prev;
    });
  };

  const visible = conversations.filter(c =>
    filter === 'all'
      ? true
      : filter === 'dms'
        ? c.type === 'direct'
        : c.type === 'group'
  );

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="flex items-center justify-between h-14 px-3 bg-chat">
        <div className="text-lg flex items-center gap-2 text-white">
          <MessageSquare className="h-5 w-5" />
          Chat
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={toggleSearch}>
            <Search className="h-4 w-4 text-white" />
          </Button>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate('/dashboard/groups')}
            title="Go to Groups"
          >
            <Users className="h-4 w-4 text-white" />
          </Button>
          <Button
  variant="ghost"
  size="icon"
  onClick={handleClose}
  className="block lg:hidden"
>
  <X className="h-4 w-4 text-white" />
</Button>

        </div>
      </div>
      <div className="flex justify-center gap-2 px-3 py-2 bg-chat">
        <button
          className={cn(
            'px-3 py-1 rounded-md text-sm',
            filter === 'all'
              ? 'bg-white text-chat'
              : 'text-white hover:bg-white/10'
          )}
          onClick={() => onFilterChange('all')}
        >
          All
        </button>
        <button
          className={cn(
            'px-3 py-1 rounded-md text-sm',
            filter === 'dms'
              ? 'bg-white text-chat'
              : 'text-white hover:bg-white/10'
          )}
          onClick={() => onFilterChange('dms')}
        >
          DMs
        </button>
        <button
          className={cn(
            'px-3 py-1 rounded-md text-sm',
            filter === 'groups'
              ? 'bg-white text-chat'
              : 'text-white hover:bg-white/10'
          )}
          onClick={() => onFilterChange('groups')}
        >
          Groups
        </button>
      </div>
      {showSearch && (
        <div className="relative px-3 py-2 bg-chat">
          <Search className="absolute left-6 top-1/2 transform -translate-y-1/2 h-4 w-4 text-chat" />
          <Input
            placeholder="Search..."
            className="pl-10 h-9 bg-chat-input border-none focus:ring-2 focus:ring-chat rounded-lg text-chat font-medium"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      )}
      <ScrollArea className="flex-1 py-2">
        {search && (
          <div>
            {searchLoading ? (
              <div className="flex justify-center py-2">
                <Loader2 className="h-4 w-4 animate-spin text-chat" />
              </div>
            ) : (
              searchResults.map(u => (
                <SearchResultItem
                  key={u.id}
                  user={u}
                  onClick={() => onStartChat(u)}
                />
              ))
            )}
            {msgSearching && (
              <div className="flex justify-center py-2">
                <Loader2 className="h-4 w-4 animate-spin text-chat" />
              </div>
            )}
            {msgResults.length > 0 && (
              <>
                <div className="px-4 py-1 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Messages
                </div>
                {msgResults.map(r => (
                  <div
                    key={`${r.type}-${r.id}`}
                    className="flex flex-col px-4 py-2 hover:bg-[#f5e6e9] cursor-pointer transition"
                    onClick={() => {
                      const id = r.type === 'group' ? String(r.group_id) : String(r.conversation_id);
                      const title = r.type === 'group' ? (r.group_name || 'Group') : r.sender_name;
                      onSelectConversation({ id, type: r.type, title } as any);
                    }}
                  >
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      <span className="font-medium text-chat">{r.sender_name}</span>
                      <span>in</span>
                      <span className="font-medium">
                        {r.type === 'group' ? r.group_name : 'DM'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 truncate">{r.content}</p>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
        {visible.map(c => (
          <ConversationRow
            key={`${c.type}-${c.id}`}
            conversation={c}
            onSelect={onSelectConversation}
            onPin={onPin}
            onlineUsers={onlineUsers}
            active={activeId === `${c.type}-${c.id}`}
          />
        ))}
      </ScrollArea>
    </div>
  );
};

export default ConversationList;

