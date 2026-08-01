import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

const GoogleAuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const { completeGoogleLogin } = useAuth();

  useEffect(() => {
    let active = true;

    const finalizeGoogleSignIn = async () => {
      try {
        await completeGoogleLogin();
      } catch (error) {
        if (!active) return;
        const message =
          error instanceof Error ? error.message : 'Unable to complete Google sign-in.';
        toast.error(message);
        navigate('/login', { replace: true });
      }
    };

    finalizeGoogleSignIn();

    return () => {
      active = false;
    };
  }, [completeGoogleLogin, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-white px-6 py-4 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin text-red-700" />
        <p className="text-sm font-medium text-red-700">Completing Google sign-in...</p>
      </div>
    </div>
  );
};

export default GoogleAuthCallback;
