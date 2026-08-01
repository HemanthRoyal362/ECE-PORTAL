import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Bell, Check, Trash2, CheckCheck, BellRing, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';
import { formatISTRelative } from '@/utils/date';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  is_read: boolean;
  created_at: string;
  data?: unknown;
}

const NotificationDropdown: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const apiBase = import.meta.env.VITE_API_URL || '/api';

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/notifications`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to fetch notifications');
      const data = (await response.json()) as Notification[];
      return data.map((n) => ({
        ...n,
        data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
      }));
    },
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/notifications/${notificationId}/read`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to mark notification as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/notifications/mark-all-read`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to mark all notifications as read');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({
        title: 'Success',
        description: 'All notifications marked as read',
      });
    },
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/notifications/${notificationId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to delete notification');
      return response.json();
    },
    onMutate: (id: string) => {
      setDeletingId(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({
        title: 'Deleted',
        description: 'Notification deleted',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to delete notification',
      });
    },
    onSettled: () => {
      setDeletingId(null);
    }
  });

  const deleteAllNotificationsMutation = useMutation({
    mutationFn: async () => {
      const token = localStorage.getItem('token');
      const response = await fetch(`${apiBase}/notifications`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Failed to delete notifications');
      return response.json();
    },
    onSuccess: () => {
      queryClient.setQueryData(['notifications'], []);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({
        title: 'Deleted',
        description: 'All notifications deleted',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to delete notifications',
      });
    },
  });

  const unreadCount = notifications.filter((n: Notification) => !n.is_read).length;

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'success': return { 
        icon: '✅', 
        bgColor: 'bg-green-50 dark:bg-green-900/20', 
        borderColor: 'border-green-200 dark:border-green-800',
        textColor: 'text-green-800 dark:text-green-200'
      };
      case 'warning': return { 
        icon: '⚠️', 
        bgColor: 'bg-orange-50 dark:bg-orange-900/20', 
        borderColor: 'border-orange-200 dark:border-orange-800',
        textColor: 'text-orange-800 dark:text-orange-200'
      };
      case 'error': return { 
        icon: '❌', 
        bgColor: 'bg-red-50 dark:bg-red-900/20', 
        borderColor: 'border-red-200 dark:border-red-800',
        textColor: 'text-red-800 dark:text-red-200'
      };
      default: return { 
        icon: 'ℹ️', 
        bgColor: 'bg-blue-50 dark:bg-blue-900/20', 
        borderColor: 'border-blue-200 dark:border-blue-800',
        textColor: 'text-blue-800 dark:text-blue-200'
      };
    }
  };

  const navigate = useNavigate();

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.is_read) {
      markAsReadMutation.mutate(notification.id);
    }
    const announcementId = (notification.data as Record<string, unknown> | undefined)?.announcementId as string | undefined;
    if (announcementId) {
      navigate('/dashboard/announcements', { state: { announcementId } });
      setOpen(false);
    }
  };

  const notificationActions = notifications.length > 0 ? (
    <div className="flex items-center gap-2 border-b border-orange-200 bg-white/70 px-4 py-3">
      {unreadCount > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => markAllAsReadMutation.mutate()}
          className="flex-1 border-orange-200 text-xs text-[#8b0000] hover:bg-[#fbeee6]"
          disabled={markAllAsReadMutation.isPending}
        >
          {markAllAsReadMutation.isPending ? (
            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
          ) : (
            <CheckCheck className="h-3 w-3 mr-1" />
          )}
          Mark all read
        </Button>
      )}
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 border-red-200 text-xs text-red-600 hover:bg-red-600 hover:text-white"
            disabled={deleteAllNotificationsMutation.isPending}
          >
            {deleteAllNotificationsMutation.isPending ? (
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            ) : (
              <Trash2 className="h-3 w-3 mr-1" />
            )}
            Clear all
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all notifications?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every notification from your list. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => deleteAllNotificationsMutation.mutate()}
            >
              Delete all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  ) : null;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button 
          variant="ghost" 
          size="icon" 
          className="relative hover:bg-[#fbeee6] transition-all duration-200"
        >
          <div className="relative">
            {unreadCount > 0 ? (
              <BellRing className="h-5 w-5 text-[#8b0000] animate-pulse" />
            ) : (
              <Bell className="h-5 w-5 text-gray-600" />
            )}
            {unreadCount > 0 && (
              <Badge 
                variant="destructive" 
                className="absolute -top-2 -right-2 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs font-bold bg-[#8b0000] animate-bounce border-2 border-white"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </Badge>
            )}
          </div>
        </Button>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent 
        align="end" 
        className="w-80 sm:w-96 max-h-[28rem] sm:max-h-[32rem] bg-[#fbf4ea] border border-orange-200 shadow-2xl rounded-xl overflow-hidden"
        sideOffset={12}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-orange-200 bg-gradient-to-r from-[#fbeee6] to-[#fdf7f2]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#8b0000] flex items-center justify-center">
              <BellRing className="h-4 w-4 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-base sm:text-lg text-[#8b0000]">Notifications</h3>
              {unreadCount > 0 && (
                <p className="text-xs text-gray-600">{unreadCount} unread message{unreadCount > 1 ? 's' : ''}</p>
              )}
            </div>
          </div>
        </div>
        {notificationActions}

        {/* Scrollable Content */}
        <div className="relative">
          <ScrollArea className="h-64 sm:h-80 overflow-y-auto">
            {isLoading ? (
              <div className="p-6 sm:p-8 text-center">
                <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[#8b0000] flex items-center justify-center">
                  <Loader2 className="h-6 w-6 text-white animate-spin" />
                </div>
                <p className="text-gray-600 font-medium">Loading notifications...</p>
                <p className="text-xs text-gray-500 mt-1">Please wait a moment</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 sm:p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                  <Bell className="h-8 w-8 text-gray-400" />
                </div>
                <p className="text-gray-600 font-medium">No notifications yet</p>
                <p className="text-xs text-gray-500 mt-1">We'll notify you when something new happens</p>
              </div>
            ) : (
              <div className="p-2">
                {notifications.map((notification: Notification, index: number) => {
                  const typeInfo = getNotificationIcon(notification.type);
                  return (
                    <div key={notification.id} className="mb-2">
                      <div
                        className={`p-4 rounded-xl border-2 transition-all duration-300 cursor-pointer hover:shadow-lg hover:scale-[1.02] group ${
                          !notification.is_read 
                            ? `${typeInfo.bgColor} ${typeInfo.borderColor} shadow-md ring-2 ring-[#8b0000]/10` 
                            : 'bg-white/70 border-gray-200 hover:bg-white hover:border-orange-200'
                        }`}
                        onClick={() => handleNotificationClick(notification)}
                      >
                        <div className="flex items-start gap-3">
                          {/* Icon */}
                          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center border-2 border-orange-100">
                            <span className="text-lg">{typeInfo.icon}</span>
                          </div>
                          
                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h4 className={`text-sm font-semibold leading-tight line-clamp-2 ${
                                !notification.is_read ? 'text-[#8b0000]' : 'text-gray-700'
                              }`}>
                                {notification.title}
                              </h4>
                              {!notification.is_read && (
                                <div className="w-3 h-3 bg-[#8b0000] rounded-full animate-pulse flex-shrink-0 mt-0.5" />
                              )}
                            </div>
                            
                            <p className="text-xs text-gray-600 mb-3 line-clamp-2 leading-relaxed">
                              {notification.message}
                            </p>
                             
                             <div className="flex items-center justify-between">
                               <p className="text-xs text-gray-500 font-medium">
                                 {formatISTRelative(notification.created_at, { addSuffix: true })}
                               </p>
                              
                              {/* Action buttons */}
                              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                {!notification.is_read && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 hover:bg-[#8b0000] hover:text-white transition-colors"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markAsReadMutation.mutate(notification.id);
                                    }}
                                    disabled={markAsReadMutation.isPending}
                                  >
                                    <Check className="h-3 w-3" />
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-red-500 hover:text-white hover:bg-red-500 transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteNotificationMutation.mutate(notification.id);
                                  }}
                                  disabled={deletingId === notification.id}
                                >
                                  {deletingId === notification.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3 w-3" />
                                  )}
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default NotificationDropdown;
