
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import NotifyToggle from '@/components/NotifyToggle';
import { useAuth } from '@/contexts/AuthContext';
import {
  Settings as SettingsIcon,
  Bell,
  Shield,
  Database,
  Download,
  Upload,
  Trash2,
  Save,
  Eye,
  EyeOff,
  Link2,
  Check,
  Loader2,
} from 'lucide-react';
import {
  getGoogleConnectionStatus,
  getGoogleConnectUrl,
  disconnectGoogle,
} from '@/lib/alumniApi';

const apiBase = import.meta.env.VITE_API_URL || '/api';

const Settings = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [maintenanceLoading, setMaintenanceLoading] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securitySaving, setSecuritySaving] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notifications, setNotifications] = useState({
    emailNotifications: true,
    announcementAlerts: true,
    attendanceReminders: true,
    gradeUpdates: true
  });

  const [security, setSecurity] = useState({
    twoFactorAuth: false,
    sessionTimeout: '30',
    loginAlerts: true
  });

  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const { user } = useAuth();
  const normalizedRole = String(user?.role || '').toLowerCase();
  const isAlumni = normalizedRole === 'alumni';
  const canManageSecurity = ['admin', 'hod', 'professor'].includes(normalizedRole);
  const canManageTwoFactor = ['admin', 'hod'].includes(normalizedRole);
  const showSystemTab = user?.role !== 'student' && user?.role !== 'professor';

  useEffect(() => {
    if (!isAlumni) return;
    getGoogleConnectionStatus()
      .then((data) => {
        setGoogleConnected(data.connected);
        setGoogleEmail(data.googleEmail || null);
      })
      .catch(() => {});

    // Handle OAuth redirect
    const params = new URLSearchParams(window.location.search);
    const googleParam = params.get('google');
    if (googleParam === 'connected') {
      toast.success('Google account connected successfully!');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (googleParam === 'error') {
      toast.error('Failed to connect Google account. Please try again.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [isAlumni]);

  const handleGoogleConnect = async () => {
    setGoogleLoading(true);
    try {
      const data = await getGoogleConnectUrl();
      window.location.href = data.url;
    } catch (error) {
      toast.error((error as Error).message || 'Failed to start Google connection');
      setGoogleLoading(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    setGoogleLoading(true);
    try {
      await disconnectGoogle();
      setGoogleConnected(false);
      setGoogleEmail(null);
      toast.success('Google account disconnected');
    } catch (error) {
      toast.error((error as Error).message || 'Failed to disconnect');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleNotificationChange = (key: string, value: boolean) => {
    setNotifications(prev => ({ ...prev, [key]: value }));
  };

  const handleSecurityChange = (key: string, value: boolean | string) => {
    setSecurity(prev => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const fetchNotificationPreferences = async () => {
      try {
        setNotificationLoading(true);
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/system/notification-preferences`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        if (!res.ok) {
          const text = await res.text();
          let message = `Failed to load notification preferences (status ${res.status})`;
          try {
            const parsed = text ? JSON.parse(text) : null;
            if (parsed?.error) message = parsed.error;
          } catch {
            if (text) message = text;
          }
          toast.error(message);
          return;
        }

        const data = await res.json();
        setNotifications({
          emailNotifications: Boolean(data?.emailNotifications),
          announcementAlerts: Boolean(data?.announcementAlerts),
          attendanceReminders: Boolean(data?.attendanceReminders),
          gradeUpdates: Boolean(data?.gradeUpdates),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load notification preferences';
        toast.error(message);
      } finally {
        setNotificationLoading(false);
      }
    };

    fetchNotificationPreferences();
  }, []);

  useEffect(() => {
    if (!canManageSecurity) {
      return;
    }

    const fetchSecurityPreferences = async () => {
      try {
        setSecurityLoading(true);
        const token = localStorage.getItem('token');
        const res = await fetch(`${apiBase}/system/security-preferences`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        if (!res.ok) {
          const text = await res.text();
          let message = `Failed to load security preferences (status ${res.status})`;
          try {
            const parsed = text ? JSON.parse(text) : null;
            if (parsed?.error) message = parsed.error;
          } catch {
            if (text) message = text;
          }
          toast.error(message);
          return;
        }

        const data = await res.json();
        setSecurity({
          twoFactorAuth: Boolean(data?.twoFactorAuth),
          sessionTimeout: String(data?.sessionTimeout ?? '30'),
          loginAlerts: Boolean(data?.loginAlerts),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load security preferences';
        toast.error(message);
      } finally {
        setSecurityLoading(false);
      }
    };

    fetchSecurityPreferences();
  }, [apiBase, canManageSecurity]);

  const handleSaveNotificationSettings = async () => {
    try {
      setNotificationSaving(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/system/notification-preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(notifications)
      });

      const text = await res.text();
      let data: { error?: string } | null = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!res.ok) {
        toast.error(data?.error || `Failed to save notification settings (status ${res.status})`);
        return;
      }

      toast.success('Notification settings saved');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save notification settings';
      toast.error(message);
    } finally {
      setNotificationSaving(false);
    }
  };

  const handleSaveSecuritySettings = async () => {
    if (!canManageSecurity) {
      toast.error('Security settings are available for admin, HOD, and professor only.');
      return;
    }

    const parsedTimeout = Number.parseInt(security.sessionTimeout, 10);
    if (!Number.isFinite(parsedTimeout) || parsedTimeout < 5 || parsedTimeout > 240) {
      toast.error('Session timeout must be between 5 and 240 minutes.');
      return;
    }

    try {
      setSecuritySaving(true);
      const token = localStorage.getItem('token');
      const payload = {
        twoFactorAuth: canManageTwoFactor ? security.twoFactorAuth : false,
        sessionTimeout: parsedTimeout,
        loginAlerts: security.loginAlerts,
      };

      const res = await fetch(`${apiBase}/system/security-preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const text = await res.text();
      let data: { error?: string; preferences?: { twoFactorAuth?: boolean; sessionTimeout?: number; loginAlerts?: boolean } } | null = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!res.ok) {
        toast.error(data?.error || `Failed to save security settings (status ${res.status})`);
        return;
      }

      if (data?.preferences) {
        setSecurity({
          twoFactorAuth: Boolean(data.preferences.twoFactorAuth),
          sessionTimeout: String(data.preferences.sessionTimeout ?? parsedTimeout),
          loginAlerts: Boolean(data.preferences.loginAlerts),
        });
      }
      toast.success('Security settings saved');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save security settings';
      toast.error(message);
    } finally {
      setSecuritySaving(false);
    }
  };

  const handlePasswordUpdate = async () => {
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      const text = await res.text();
      let data: { error?: string } | null = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        // ignore JSON parse errors
      }

      console.log('Password update response', { status: res.status, data });

      if (!res.ok) {
        toast.error(data?.error || `Failed to update password (status ${res.status})`);
        return;
      }
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(message);
    }
  };

  const handleCreateBackup = async () => {
    try {
      setBackupLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/system/backup`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const text = await res.text();
        let message = `Failed to create backup (status ${res.status})`;
        try {
          const parsed = text ? JSON.parse(text) : null;
          if (parsed?.error) message = parsed.error;
        } catch {
          if (text) message = text;
        }
        toast.error(message);
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename=\"?([^\";]+)\"?/i);
      const fileName = match?.[1] || `ece_portal_backup_${Date.now()}.json`;

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Database backup downloaded');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create backup';
      toast.error(message);
    } finally {
      setBackupLoading(false);
    }
  };

  const handleRunMaintenance = async () => {
    try {
      setMaintenanceLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/system/maintenance`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const text = await res.text();
      let data: {
        error?: string;
        summary?: {
          expiredOtpCleared?: number;
          analyzedTables?: number;
        };
      } | null = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!res.ok) {
        toast.error(data?.error || `Failed to run maintenance (status ${res.status})`);
        return;
      }

      const analyzed = data?.summary?.analyzedTables ?? 0;
      const cleared = data?.summary?.expiredOtpCleared ?? 0;
      toast.success(`Maintenance completed. Tables analyzed: ${analyzed}, expired OTPs cleared: ${cleared}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to run maintenance';
      toast.error(message);
    } finally {
      setMaintenanceLoading(false);
    }
  };

  const handleExportData = async () => {
    try {
      setExportLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${apiBase}/system/export-data`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const text = await res.text();
        let message = `Failed to export data (status ${res.status})`;
        try {
          const parsed = text ? JSON.parse(text) : null;
          if (parsed?.error) message = parsed.error;
        } catch {
          if (text) message = text;
        }
        toast.error(message);
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename=\"?([^\";]+)\"?/i);
      const fileName = match?.[1] || 'data_export.pdf';

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success('Data export downloaded');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export data';
      toast.error(message);
    } finally {
      setExportLoading(false);
    }
  };

  const pageBackground = 'linear-gradient(135deg, #f8fafc 0%, #fff7ed 44%, #ecfdf5 100%)';
  const panelClassName = 'overflow-hidden border border-slate-200 bg-white/95 shadow-[0_16px_40px_rgba(15,23,42,0.08)]';
  const panelHeaderClassName = 'border-b border-slate-200 bg-gradient-to-r from-[#fff7ed] via-white to-[#eefcf5]';
  const labelClassName = 'text-sm font-semibold text-slate-700';
  const selectClassName =
    'mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[#8b0000] focus:ring-2 focus:ring-[#8b0000]/15';
  const primaryButtonClassName = 'bg-[#8b0000] text-white hover:bg-[#a11d1d]';
  const outlineButtonClassName = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
  const dangerButtonClassName = 'bg-red-600 text-white hover:bg-red-700';

  const SettingsPanel = ({
    icon: Icon,
    title,
    description,
    children,
  }: {
    icon: React.ElementType;
    title: string;
    description: string;
    children: React.ReactNode;
  }) => (
    <Card className={panelClassName}>
      <CardHeader className={panelHeaderClassName}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#8b0000] text-white shadow-sm">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl text-slate-950">{title}</CardTitle>
              <CardDescription className="mt-1 text-sm text-slate-500">{description}</CardDescription>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 sm:p-6">{children}</CardContent>
    </Card>
  );

  const SettingRow = ({
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: React.ReactNode;
  }) => (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );

  const DataAction = ({
    icon: Icon,
    title,
    description,
    tone = 'default',
    children,
  }: {
    icon: React.ElementType;
    title: string;
    description: string;
    tone?: 'default' | 'danger';
    children: React.ReactNode;
  }) => (
    <div
      className={`rounded-lg border p-4 ${
        tone === 'danger'
          ? 'border-red-200 bg-red-50/70'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              tone === 'danger' ? 'bg-red-100 text-red-700' : 'bg-blue-50 text-blue-700'
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h4 className={`font-semibold ${tone === 'danger' ? 'text-red-700' : 'text-slate-900'}`}>{title}</h4>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
          </div>
        </div>
        <div className="shrink-0">{children}</div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen px-4 py-5 sm:px-6 lg:px-8"
      style={{ background: pageBackground }}
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="rounded-lg border border-[#ead6cc] bg-white/95 p-4 shadow-[0_12px_32px_rgba(91,32,21,0.08)] sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#8b0000]">Account Controls</p>
              <h1 className="mt-2 text-2xl font-bold text-slate-950 sm:text-3xl">Settings</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-500 sm:text-base">
                Manage account preferences, notifications, security, privacy, and system tools.
              </p>
            </div>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Signed in as <span className="font-semibold capitalize">{normalizedRole || 'user'}</span>
            </div>
          </div>
        </div>

        <Tabs defaultValue="general" className="space-y-5">
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <TabsList className="inline-grid h-auto w-max grid-flow-col gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm sm:w-full sm:grid-flow-row sm:grid-cols-4 lg:grid-cols-6">
              <TabsTrigger value="general" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                General
              </TabsTrigger>
              <TabsTrigger value="notifications" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                Notifications
              </TabsTrigger>
              <TabsTrigger value="security" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                Security
              </TabsTrigger>
              <TabsTrigger value="data" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                Data &amp; Privacy
              </TabsTrigger>
              {isAlumni && (
                <TabsTrigger value="integrations" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                  Integrations
                </TabsTrigger>
              )}
              {showSystemTab && (
                <TabsTrigger value="system" className="min-h-10 whitespace-nowrap rounded-md px-4 text-sm data-[state=active]:bg-[#8b0000] data-[state=active]:text-white">
                  System
                </TabsTrigger>
              )}
            </TabsList>
          </div>

        <TabsContent value="general">
          <SettingsPanel
            icon={SettingsIcon}
            title="General Settings"
            description="Basic display, language, and regional preferences."
          >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClassName}>Theme Preference</label>
                  <select className={selectClassName}>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                  </select>
                </div>

                <div>
                  <label className={labelClassName}>Language</label>
                  <select className={selectClassName}>
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                    <option value="ta">Tamil</option>
                    <option value="te">Telugu</option>
                  </select>
                </div>

                <div>
                  <label className={labelClassName}>Time Zone</label>
                  <select className={selectClassName}>
                    <option value="IST">India Standard Time (IST)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>

                <div>
                  <label className={labelClassName}>Date Format</label>
                  <select className={selectClassName}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
              </div>

              <Button
                className={`mt-6 w-full sm:w-auto ${primaryButtonClassName}`}
              >
                <Save className="h-4 w-4 mr-2" />
                Save General Settings
              </Button>
          </SettingsPanel>
        </TabsContent>

        <TabsContent value="notifications">
          <SettingsPanel
            icon={Bell}
            title="Notification Preferences"
            description="Choose which alerts should reach you and where they appear."
          >
              <div className="space-y-3">
                <SettingRow title="Email Notifications" description="Receive notifications via email.">
                  <Switch
                    checked={notifications.emailNotifications}
                    onCheckedChange={(value) => handleNotificationChange('emailNotifications', value)}
                    disabled={notificationLoading || notificationSaving}
                  />
                </SettingRow>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <NotifyToggle />
                </div>

                <SettingRow title="Announcement Alerts" description="Get notified about new announcements.">
                  <Switch
                    checked={notifications.announcementAlerts}
                    onCheckedChange={(value) => handleNotificationChange('announcementAlerts', value)}
                    disabled={notificationLoading || notificationSaving}
                  />
                </SettingRow>

                <SettingRow title="Attendance Reminders" description="Reminders for low attendance.">
                  <Switch
                    checked={notifications.attendanceReminders}
                    onCheckedChange={(value) => handleNotificationChange('attendanceReminders', value)}
                    disabled={notificationLoading || notificationSaving}
                  />
                </SettingRow>

                <SettingRow title="Grade Updates" description="Notifications when grades are updated.">
                  <Switch
                    checked={notifications.gradeUpdates}
                    onCheckedChange={(value) => handleNotificationChange('gradeUpdates', value)}
                    disabled={notificationLoading || notificationSaving}
                  />
                </SettingRow>
              </div>

              <Button
                className={`mt-6 w-full sm:w-auto ${primaryButtonClassName}`}
                onClick={handleSaveNotificationSettings}
                disabled={notificationLoading || notificationSaving}
              >
                <Bell className="h-4 w-4 mr-2" />
                {notificationSaving ? 'Saving...' : 'Save Notification Settings'}
              </Button>
          </SettingsPanel>
        </TabsContent>

        <TabsContent value="security">
          <SettingsPanel
            icon={Shield}
            title="Security Settings"
            description="Manage passwords, sessions, and sign-in protection."
          >
              <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <label className={labelClassName}>Change Password</label>
                  <div className="mt-3 space-y-3">
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="Current password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b0000] hover:bg-red-50"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <Input
                      type="password"
                      placeholder="New password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <Input
                      type="password"
                      placeholder="Confirm new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <SettingRow
                    title="Two-Factor Authentication"
                    description={
                      canManageTwoFactor
                        ? 'Add an extra layer of security'
                        : 'Available for admin and HOD accounts only'
                    }
                  >
                  <Switch
                    checked={security.twoFactorAuth}
                    onCheckedChange={(value) => handleSecurityChange('twoFactorAuth', value)}
                    disabled={!canManageTwoFactor || securityLoading || securitySaving}
                  />
                  </SettingRow>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <label className={labelClassName}>Session Timeout (minutes)</label>
                  <Input
                    type="number"
                    value={security.sessionTimeout}
                    onChange={(e) => handleSecurityChange('sessionTimeout', e.target.value)}
                    className="mt-1"
                    min={5}
                    max={240}
                    disabled={!canManageSecurity || securityLoading || securitySaving}
                  />
                </div>

                  <SettingRow title="Login Alerts" description="Get notified of login attempts.">
                  <Switch
                    checked={security.loginAlerts}
                    onCheckedChange={(value) => handleSecurityChange('loginAlerts', value)}
                    disabled={!canManageSecurity || securityLoading || securitySaving}
                  />
                  </SettingRow>
                </div>
              </div>

                {!canManageSecurity && (
                <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    Security preferences are available only for admin, HOD, and professor roles.
                  </p>
                )}

              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button
                  className={primaryButtonClassName}
                  onClick={handleSaveSecuritySettings}
                  disabled={!canManageSecurity || securityLoading || securitySaving}
                >
                  <Shield className="h-4 w-4 mr-2" />
                  {securitySaving ? 'Saving...' : 'Save Security Settings'}
                </Button>
                <Button
                  onClick={handlePasswordUpdate}
                  variant="outline"
                  className={outlineButtonClassName}
                >
                  Update Password
                </Button>
              </div>
          </SettingsPanel>
        </TabsContent>

        <TabsContent value="data">
          <SettingsPanel
            icon={Database}
            title="Data & Privacy"
            description="Export, import, and manage account data."
          >
              <div className="space-y-3">
                <DataAction
                  icon={Download}
                  title="Export Your Data"
                  description="Download a copy of your academic records, attendance, and other data."
                >
                  <Button
                    className={primaryButtonClassName}
                    onClick={handleExportData}
                    disabled={exportLoading}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    {exportLoading ? 'Exporting...' : 'Export Data'}
                  </Button>
                </DataAction>

                <DataAction
                  icon={Upload}
                  title="Import Data"
                  description="Import your data from previous academic systems."
                >
                  <Button className={primaryButtonClassName}>
                    <Upload className="h-4 w-4 mr-2" />
                    Import Data
                  </Button>
                </DataAction>

                <DataAction
                  icon={Trash2}
                  title="Delete Account"
                  description="Permanently delete your account and all associated data."
                  tone="danger"
                >
                  <Button className={dangerButtonClassName}>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Account
                  </Button>
                </DataAction>
              </div>
          </SettingsPanel>
        </TabsContent>

        {showSystemTab && (
          <TabsContent value="system">
            <SettingsPanel
              icon={SettingsIcon}
              title="System Settings"
              description="System administration and maintenance options."
            >
                <div className="grid gap-3 lg:grid-cols-2">
                  <DataAction icon={Database} title="Database Backup" description="Create a backup of the system database.">
                    <Button
                      className={primaryButtonClassName}
                      onClick={handleCreateBackup}
                      disabled={backupLoading}
                    >
                      <Database className="h-4 w-4 mr-2" />
                      {backupLoading ? 'Creating Backup...' : 'Create Backup'}
                    </Button>
                  </DataAction>

                  <DataAction icon={SettingsIcon} title="System Maintenance" description="Perform system cleanup and optimization.">
                    <Button
                      className={primaryButtonClassName}
                      onClick={handleRunMaintenance}
                      disabled={maintenanceLoading}
                    >
                      <SettingsIcon className="h-4 w-4 mr-2" />
                      {maintenanceLoading ? 'Running Maintenance...' : 'Run Maintenance'}
                    </Button>
                  </DataAction>
                </div>

                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="font-semibold text-slate-900">System Information</h4>
                    <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div className="flex justify-between rounded-md bg-white px-3 py-2">
                        <span>Version:</span>
                        <span className="font-semibold">1.2.0</span>
                      </div>
                      <div className="flex justify-between rounded-md bg-white px-3 py-2">
                        <span>Last Updated:</span>
                        <span className="font-semibold">January 15, 2024</span>
                      </div>
                      <div className="flex justify-between rounded-md bg-white px-3 py-2">
                        <span>Database Size:</span>
                        <span className="font-semibold">245 MB</span>
                      </div>
                      <div className="flex justify-between rounded-md bg-white px-3 py-2">
                        <span>Active Users:</span>
                        <span className="font-semibold">1,247</span>
                      </div>
                    </div>
                  </div>
            </SettingsPanel>
          </TabsContent>
        )}

        {isAlumni && (
          <TabsContent value="integrations">
            <SettingsPanel
              icon={Link2}
              title="Integrations"
              description="Connect external services to enhance your mentorship experience."
            >
                <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm">
                        <svg viewBox="0 0 24 24" className="h-7 w-7" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-gray-900">Google Account</h3>
                        <p className="mt-1 text-sm text-gray-500">
                          Connect your Google account to schedule Google Meet sessions directly from mentorship requests.
                          Calendar events and Meet links are created automatically.
                        </p>
                        {googleConnected && googleEmail && (
                          <p className="mt-2 text-sm font-medium text-emerald-600 flex items-center gap-1.5">
                            <Check className="h-4 w-4" />
                            Connected as {googleEmail}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    {googleConnected ? (
                      <Button
                        variant="outline"
                        className="rounded-lg border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={handleGoogleDisconnect}
                        disabled={googleLoading}
                      >
                        {googleLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Disconnect
                      </Button>
                    ) : (
                      <Button
                        className={primaryButtonClassName}
                        onClick={handleGoogleConnect}
                        disabled={googleLoading}
                      >
                        {googleLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Connect Google Account
                      </Button>
                    )}
                  </div>
                </div>
            </SettingsPanel>
          </TabsContent>
        )}
      </Tabs>
      </div>
    </div>
  );
};

export default Settings;
