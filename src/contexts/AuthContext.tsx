import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '@/types';
import { cacheProfileImage, clearProfileImageCache } from '@/lib/profileImageCache';
import { enablePush } from '@/push';
import { toast } from 'sonner';
import { getSupabaseClient, isSupabaseAuthConfigured } from '@/lib/supabase';

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyLoginOtp: (email: string, otp: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  completeGoogleLogin: () => Promise<void>;
  logout: () => void;
  loading: boolean;
}

interface BackendAuthResponse {
  token: string;
  user: User & {
    profile_image?: string;
    profileImage?: string;
    id: number | string;
    alumniProfileNeedsSetup?: boolean;
  };
}

interface LoginOtpChallengeResponse {
  requiresOtp: true;
  email: string;
  otpExpiresInMinutes: number;
}

interface LoginSuccessResponse {
  requiresOtp: false;
}

type LoginResult = LoginOtpChallengeResponse | LoginSuccessResponse;

const dashboardRoutes = {
  admin: '/dashboard',
  hod: '/dashboard/hod',
  professor: '/dashboard/professor',
  student: '/dashboard/student',
  alumni: '/dashboard/alumni',
} as const;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const extractErrorMessage = async (response: Response, fallback: string) => {
  const payload = await response.json().catch(() => ({}));
  if (payload && typeof payload === 'object') {
    const maybeError = payload as { error?: string; message?: string };
    return maybeError.error || maybeError.message || fallback;
  }
  return fallback;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const navigate = useNavigate();
  const inactivityTimerRef = useRef<number | null>(null);
  const inactivityResetHandlerRef = useRef<(() => void) | null>(null);

  const clearInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current !== null) {
      window.clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
  }, []);

  const removeInactivityTracking = useCallback(() => {
    const handler = inactivityResetHandlerRef.current;
    if (handler) {
      ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((eventName) => {
        window.removeEventListener(eventName, handler);
      });
      inactivityResetHandlerRef.current = null;
    }
    clearInactivityTimer();
  }, [clearInactivityTimer]);

  const performLogout = useCallback((redirectPath: string) => {
    removeInactivityTracking();
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    clearProfileImageCache();

    if (isSupabaseAuthConfigured) {
      getSupabaseClient().auth.signOut().catch(() => {
        // Ignore cleanup errors during logout.
      });
    }

    // Only allow internal paths to prevent open redirect
    const safePath = redirectPath.startsWith('/') && !redirectPath.startsWith('//') ? redirectPath : '/login';
    window.location.href = safePath;
  }, [removeInactivityTracking]);

  const setupInactivityTracking = useCallback((minutes: number) => {
    removeInactivityTracking();

    const timeoutMs = minutes * 60 * 1000;
    const resetTimer = () => {
      clearInactivityTimer();
      inactivityTimerRef.current = window.setTimeout(() => {
        toast.error('Logged out due to inactivity.');
        performLogout('/login');
      }, timeoutMs);
    };

    inactivityResetHandlerRef.current = resetTimer;
    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach((eventName) => {
      window.addEventListener(eventName, resetTimer, { passive: true });
    });
    resetTimer();
  }, [clearInactivityTimer, performLogout, removeInactivityTracking]);

  const configureInactivityTimeout = useCallback(async (authenticatedUser: User, token: string) => {
    const role = String(authenticatedUser.role || '').toLowerCase();
    if (!['admin', 'hod', 'professor'].includes(role)) {
      removeInactivityTracking();
      return;
    }

    try {
      const response = await fetch(`${apiBase}/system/security-preferences`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        removeInactivityTracking();
        return;
      }

      const payload = await response.json().catch(() => ({}));
      const timeoutMinutes = Number.parseInt(String(payload?.sessionTimeout ?? ''), 10);
      if (!Number.isFinite(timeoutMinutes) || timeoutMinutes < 5 || timeoutMinutes > 240) {
        removeInactivityTracking();
        return;
      }

      setupInactivityTracking(timeoutMinutes);
    } catch {
      removeInactivityTracking();
    }
  }, [apiBase, removeInactivityTracking, setupInactivityTracking]);

  const applyAuthenticatedSession = async (payload: BackendAuthResponse) => {
    const { token, user: userInfo } = payload;
    const normalizedUserInfo = { ...userInfo } as typeof userInfo & {
      profile_image?: string;
      profileImage?: string;
    };

    if ('profile_image' in normalizedUserInfo) {
      normalizedUserInfo.profileImage = normalizedUserInfo.profile_image;
      delete normalizedUserInfo.profile_image;
    }

    const id = Number(normalizedUserInfo.id);
    if (Number.isNaN(id)) {
      throw new Error('Invalid user ID');
    }

    const sanitizedUser: User = { ...normalizedUserInfo, id };

    setUser(sanitizedUser);
    localStorage.setItem('user', JSON.stringify(sanitizedUser));
    localStorage.setItem('token', token);

    if (sanitizedUser.profileImage) {
      cacheProfileImage(sanitizedUser.profileImage);
    }

    void configureInactivityTimeout(sanitizedUser, token);

    const targetRoute = normalizedUserInfo.alumniProfileNeedsSetup
      ? '/dashboard/alumni/profile'
      : dashboardRoutes[sanitizedUser.role as keyof typeof dashboardRoutes] || '/dashboard';
    navigate(targetRoute, { replace: true });

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        enablePush([], sanitizedUser.id).catch(() =>
          toast.error(
            'Enable notifications in your browser settings to receive updates.',
          ),
        );
      } else if (Notification.permission === 'denied') {
        toast.error('Enable notifications in your browser settings to receive updates.');
      }
    }
  };

  useEffect(() => {
    const verifyStoredAuth = async () => {
      const storedUser = localStorage.getItem('user');
      const cachedImage = localStorage.getItem('profileImageCache');
      const token = localStorage.getItem('token');

      if (storedUser && token) {
        try {
          const parsed = JSON.parse(storedUser) as User & { profile_image?: string };
          if (typeof parsed.id === 'number') {
            if ('profile_image' in parsed) {
              parsed.profileImage = parsed.profile_image;
              delete parsed.profile_image;
            }

            localStorage.setItem('user', JSON.stringify(parsed));
            setUser(parsed);

            if (!cachedImage && parsed.profileImage) {
              cacheProfileImage(parsed.profileImage);
            }

            const response = await fetch(`${apiBase}/auth/refresh`, {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            });

            if (!response.ok) {
              throw new Error('Token verification failed');
            }

            const data = (await response.json().catch(() => ({}))) as Partial<BackendAuthResponse>;
            let activeUser = parsed;

            if (data.user) {
              const normalizedUserInfo = { ...data.user } as BackendAuthResponse['user'];

              if ('profile_image' in normalizedUserInfo) {
                normalizedUserInfo.profileImage = normalizedUserInfo.profile_image;
                delete normalizedUserInfo.profile_image;
              }

              const id = Number(normalizedUserInfo.id);
              if (!Number.isNaN(id)) {
                activeUser = { ...normalizedUserInfo, id };
                localStorage.setItem('user', JSON.stringify(activeUser));
                setUser(activeUser);

                if (activeUser.profileImage) {
                  cacheProfileImage(activeUser.profileImage);
                }
              }
            }

            if (data.token) {
              localStorage.setItem('token', data.token);
            }

            const activeToken = data.token || token;
            void configureInactivityTimeout(activeUser, activeToken);

            if (data.user?.alumniProfileNeedsSetup) {
              navigate('/dashboard/alumni/profile', { replace: true });
            } else if (activeUser.role !== parsed.role) {
              const targetRoute =
                dashboardRoutes[activeUser.role as keyof typeof dashboardRoutes] || '/dashboard';
              navigate(targetRoute, { replace: true });
            }
          }
        } catch {
          performLogout('/login');
        }
      }

      setLoading(false);
    };

    verifyStoredAuth();
  }, [apiBase, configureInactivityTimeout, navigate, performLogout]);

  useEffect(() => {
    const syncStoredUser = () => {
      const storedUser = localStorage.getItem('user');
      if (!storedUser) {
        setUser(null);
        return;
      }

      try {
        const parsed = JSON.parse(storedUser) as User & { profile_image?: string };
        if ('profile_image' in parsed) {
          parsed.profileImage = parsed.profile_image;
          delete parsed.profile_image;
        }

        localStorage.setItem('user', JSON.stringify(parsed));
        setUser(parsed);

        if (parsed.profileImage && !localStorage.getItem('profileImageCache')) {
          void cacheProfileImage(parsed.profileImage);
        }
      } catch {
        // Ignore malformed session payloads; the next auth refresh will handle cleanup if needed.
      }
    };

    window.addEventListener('auth-user-updated', syncStoredUser);
    window.addEventListener('storage', syncStoredUser);

    return () => {
      window.removeEventListener('auth-user-updated', syncStoredUser);
      window.removeEventListener('storage', syncStoredUser);
    };
  }, []);

  const login = async (email: string, password: string): Promise<LoginResult> => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    removeInactivityTracking();

    const response = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'Login failed');
      throw new Error(message);
    }

    const payload = (await response.json()) as Partial<LoginOtpChallengeResponse> & BackendAuthResponse;
    if (payload.requiresOtp) {
      return {
        requiresOtp: true,
        email: payload.email || email,
        otpExpiresInMinutes: Number(payload.otpExpiresInMinutes) || 10,
      };
    }

    const data = payload as BackendAuthResponse;
    await applyAuthenticatedSession(data);
    return { requiresOtp: false };
  };

  const verifyLoginOtp = async (email: string, otp: string): Promise<void> => {
    const response = await fetch(`${apiBase}/auth/verify-login-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, otp }),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'OTP verification failed');
      throw new Error(message);
    }

    const data = (await response.json()) as BackendAuthResponse;
    await applyAuthenticatedSession(data);
  };

  const loginWithGoogle = async (): Promise<void> => {
    if (!isSupabaseAuthConfigured) {
      throw new Error(
        'Google sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      );
    }

    const supabase = getSupabaseClient();
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });

    if (error) {
      throw new Error(error.message || 'Unable to start Google sign-in.');
    }

    if (data?.url) {
      // Validate redirect URL is HTTPS and from a trusted domain
      try {
        const redirectUrl = new URL(data.url);
        if (redirectUrl.protocol !== 'https:') {
          throw new Error('Invalid OAuth redirect: non-HTTPS');
        }
      } catch {
        throw new Error('Invalid OAuth redirect URL.');
      }
      window.location.assign(data.url);
      return;
    }

    throw new Error('Unable to open Google sign-in page.');
  };

  const completeGoogleLogin = async (): Promise<void> => {
    if (!isSupabaseAuthConfigured) {
      throw new Error(
        'Google sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      );
    }

    const supabase = getSupabaseClient();
    const search = new URLSearchParams(window.location.search);
    const authCode = search.get('code');

    let session = (await supabase.auth.getSession()).data.session;

    if (!session?.access_token && authCode) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(authCode);
      if (error) {
        throw new Error(error.message || 'Unable to validate Google sign-in session.');
      }
      session = data.session;
    }

    const accessToken = session?.access_token;
    if (!accessToken) {
      throw new Error('Google sign-in session not found. Please try again.');
    }

    const response = await fetch(`${apiBase}/auth/google/supabase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ accessToken }),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(
        response,
        'Google sign-in failed for this portal account.',
      );
      throw new Error(message);
    }

    const data = (await response.json()) as BackendAuthResponse;
    await applyAuthenticatedSession(data);
  };

  const logout = () => {
    performLogout('/');
  };

  useEffect(() => () => removeInactivityTracking(), [removeInactivityTracking]);

  return (
    <AuthContext.Provider
      value={{ user, login, verifyLoginOtp, loginWithGoogle, completeGoogleLogin, logout, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
};
