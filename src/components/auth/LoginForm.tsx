import React, { useState, Suspense, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronRight, Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useLoader, useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import * as THREE from 'three';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';

// 3D primitives for fallback
const Student3D = () => (
  <mesh>
    <boxGeometry args={[1, 1.5, 1]} />
    <meshStandardMaterial color="#b3112eff" />
  </mesh>
);

const HOD3D = () => (
  <mesh>
    <coneGeometry args={[1, 2, 32]} />
    <meshStandardMaterial color="#059669" />
  </mesh>
);

const Admin3D = () => (
  <mesh>
    <torusGeometry args={[1, 0.3, 16, 100]} />
    <meshStandardMaterial color="#f59e42" />
  </mesh>
);

const Alumni3D = () => (
  <mesh>
    <dodecahedronGeometry args={[1]} />
    <meshStandardMaterial color="#a21caf" />
  </mesh>
);

// RGUKT 3D logo loader with spinning and color change, no user flipping
const RGUKTLogo3D = () => {
  // Use the correct path and type for useRef
  const gltf = useLoader(GLTFLoader, '/rgukt.glb');
  const logoRef = useRef<THREE.Object3D>(null);

  // Always spin the logo
  useFrame(() => {
    if (logoRef.current) {
      // @ts-expect-error rotation is not defined on Object3D in this context
      logoRef.current.rotation.y += 0.02;
    }
  });

  // Change color of all mesh materials to match website theme (red-700 and yellow-400)
  React.useEffect(() => {
    if (gltf.scene) {
      gltf.scene.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh && child.material) {
          // Use a gradient or two colors for more branding effect
          (child.material as THREE.MeshStandardMaterial).color.set('#b91c1c'); // Tailwind red-700
          if (
            child.material.name &&
            child.material.name.toLowerCase().includes('accent')
          ) {
            (child.material as THREE.MeshStandardMaterial).color.set('#facc15'); // Tailwind yellow-400
          }
        }
      });
    }
  }, [gltf]);

  return <primitive object={gltf.scene} scale={2.2} ref={logoRef} />;
};

const LoginForm = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpExpiresInMinutes, setOtpExpiresInMinutes] = useState<number | null>(null);
  const [otpRequired, setOtpRequired] = useState(false);
  const [isOtpLoading, setIsOtpLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isGoogleHovered, setIsGoogleHovered] = useState(false);
  const [isSignInHovered, setIsSignInHovered] = useState(false);
  const { login, verifyLoginOtp, loginWithGoogle } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = await login(email, password);
      if (result.requiresOtp) {
        setOtpRequired(true);
        setOtpEmail(result.email || email);
        setOtpExpiresInMinutes(result.otpExpiresInMinutes || null);
        setOtp('');
        toast.success('OTP sent to your email.');
        return;
      }
      toast.success('Login successful!');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed. Please try again.';
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpEmail || !otp.trim()) {
      toast.error('Enter OTP to continue.');
      return;
    }

    setIsOtpLoading(true);
    try {
      await verifyLoginOtp(otpEmail, otp.trim());
      toast.success('Login successful!');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OTP verification failed.';
      toast.error(message);
    } finally {
      setIsOtpLoading(false);
    }
  };

  const handleBackToPasswordLogin = () => {
    setOtpRequired(false);
    setOtp('');
    setOtpEmail('');
    setOtpExpiresInMinutes(null);
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Google sign-in failed. Please try again.';
      toast.error(message);
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 p-4 transition-colors">
      <motion.div
        className="w-full max-w-2xl space-y-6"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.div
          className="text-center"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <h1 className="text-3xl font-bold text-red-700">Department of ECE</h1>
          <p className="text-gray-500 dark:text-gray-400">Academic Portal & Management System</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
        <Card className="flex flex-col md:flex-row shadow-lg overflow-hidden dark:bg-gray-800 border-none">
          {/* Left side with animated logo/image or 3D model */}
          <div className="md:w-1/2 flex items-center justify-center p-8 bg-gray-50 dark:bg-gray-900 transition-colors">
            <div className="flex flex-col items-center justify-center space-y-4 animate-fade-in transition-transform duration-500 w-full">
              <div className="h-32 w-32 md:h-48 md:w-48">
                <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
                  <ambientLight intensity={0.7} />
                  <directionalLight position={[2, 2, 2]} />
                  <OrbitControls enableZoom={false} enableRotate={false} /> {/* Prevent user flipping */}
                  <Suspense fallback={null}>
                    <RGUKTLogo3D />
                  </Suspense>
                </Canvas>
              </div>
              <p className="text-lg font-semibold text-gray-700 dark:text-gray-300 mt-2"></p>
            </div>
          </div>

          {/* Right side with the login form */}
          <div className="md:w-1/2 p-8 flex items-center dark:bg-gray-800">
            <div className="w-full">
              <CardHeader className="p-0 mb-6">
                <CardTitle className="text-2xl font-bold text-red-700">
                  {otpRequired ? 'Verify OTP' : 'Sign In'}
                </CardTitle>
                <CardDescription className="text-gray-500 dark:text-gray-400">
                  {otpRequired
                    ? `Enter the OTP sent to ${otpEmail || email}${otpExpiresInMinutes ? ` (valid for ${otpExpiresInMinutes} minutes)` : ''}`
                    : 'Enter your credentials to access the portal'}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {!otpRequired ? (
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-2">
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 dark:text-gray-500" />
                        <Input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Enter your email"
                          required
                          className="pl-10 transition-all duration-300 focus:border-red-700 dark:bg-gray-700 dark:text-white"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 dark:text-gray-500 z-10" />
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          required
                          className="pl-10 pr-10 transition-all duration-300 focus:border-red-700 dark:bg-gray-700 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      <div className="text-right">
                        <Link to="/forgot-password" className="text-sm text-red-700 hover:underline">
                          Forgot Password?
                        </Link>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      className="w-full bg-red-700 hover:bg-gradient-to-r hover:from-red-600 hover:to-red-800 transition-all duration-300 transform hover:scale-[1.02] hover:shadow-xl relative overflow-hidden group"
                      disabled={isLoading || isGoogleLoading}
                      onMouseEnter={() => setIsSignInHovered(true)}
                      onMouseLeave={() => setIsSignInHovered(false)}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 animate-shimmer"></div>

                      {isLoading ? (
                        <div className="flex items-center justify-center relative z-10">
                          <div className="relative mr-3">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="white"
                                strokeWidth="3"
                                fill="none"
                              />
                              <path
                                className="opacity-75"
                                fill="white"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                              />
                            </svg>
                            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 bg-yellow-400 rounded-full animate-pulse"></span>
                          </div>
                          <span className="text-white font-medium">Signing In...</span>
                        </div>
                      ) : (
                        <span className="flex items-center justify-center relative z-10">
                          <span className={`transition-all duration-300 ${isSignInHovered ? 'tracking-wide' : ''}`}>
                            Sign In
                          </span>
                          <ChevronRight
                            className={`h-4 w-4 ml-2 transition-all duration-300 ${isSignInHovered ? 'translate-x-1 scale-110' : ''}`}
                          />
                        </span>
                      )}
                    </Button>

                    <div className="relative">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-gray-200 dark:border-gray-700" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-white px-2 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                          Or continue with
                        </span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-gray-300 text-gray-800 hover:bg-gradient-to-r hover:from-red-50 hover:to-yellow-50 hover:border-red-300 dark:border-gray-600 dark:text-gray-200 dark:hover:from-red-950/20 dark:hover:to-yellow-950/20 dark:hover:border-red-700 transition-all duration-300 transform hover:scale-[1.02] hover:shadow-lg relative overflow-hidden group"
                      onClick={handleGoogleSignIn}
                      onMouseEnter={() => setIsGoogleHovered(true)}
                      onMouseLeave={() => setIsGoogleHovered(false)}
                      disabled={isLoading || isGoogleLoading}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-red-100/0 via-red-100/50 to-yellow-100/0 dark:from-red-900/0 dark:via-red-900/30 dark:to-yellow-900/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 animate-shimmer"></div>

                      {isGoogleLoading ? (
                        <div className="flex items-center justify-center relative z-10">
                          <div className="relative">
                            <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="url(#gradient1)"
                                strokeWidth="4"
                                fill="none"
                              />
                              <path
                                className="opacity-75"
                                fill="url(#gradient2)"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                              />
                              <defs>
                                <linearGradient id="gradient1" x1="0%" y1="0%" x2="100%" y2="100%">
                                  <stop offset="0%" stopColor="#b91c1c" />
                                  <stop offset="100%" stopColor="#facc15" />
                                </linearGradient>
                                <linearGradient id="gradient2" x1="0%" y1="0%" x2="100%" y2="0%">
                                  <stop offset="0%" stopColor="#b91c1c" />
                                  <stop offset="50%" stopColor="#dc2626" />
                                  <stop offset="100%" stopColor="#facc15" />
                                </linearGradient>
                              </defs>
                            </svg>
                            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 bg-red-600 rounded-full animate-pulse"></span>
                          </div>
                          <span className="bg-gradient-to-r from-red-700 to-yellow-600 bg-clip-text text-transparent font-medium">
                            Redirecting to Google...
                          </span>
                        </div>
                      ) : (
                        <span className="flex items-center justify-center gap-2 relative z-10">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            className={`h-5 w-5 transition-transform duration-300 ${isGoogleHovered ? 'rotate-[360deg] scale-110' : ''}`}
                          >
                            <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.658 29.193 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.06 0 5.842 1.154 7.96 3.04l5.657-5.657C34.053 6.053 29.277 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
                            <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.06 0 5.842 1.154 7.96 3.04l5.657-5.657C34.053 6.053 29.277 4 24 4c-7.682 0-14.311 4.337-17.694 10.691z" />
                            <path fill="#4CAF50" d="M24 44c5.176 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.143 35.091 26.715 36 24 36c-5.172 0-9.625-3.326-11.283-7.946l-6.522 5.025C9.539 39.556 16.227 44 24 44z" />
                            <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.045 12.045 0 0 1-4.084 5.571h-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
                          </svg>
                          <span className={`transition-all duration-300 ${isGoogleHovered ? 'tracking-wide' : ''}`}>
                            Sign in with Google
                          </span>
                          {isGoogleHovered && (
                            <span className="ml-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300">{'->'}</span>
                          )}
                        </span>
                      )}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <Input
                      type="email"
                      value={otpEmail}
                      disabled
                      className="bg-gray-100 dark:bg-gray-700"
                    />
                    <Input
                      id="login-otp"
                      value={otp}
                      onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      required
                      className="tracking-widest text-center text-lg"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        className="flex-1 bg-red-700 text-white hover:bg-red-800"
                        disabled={isOtpLoading}
                      >
                        {isOtpLoading ? 'Verifying...' : 'Verify OTP'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleBackToPasswordLogin}
                        disabled={isOtpLoading}
                      >
                        Back
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </div>
          </div>
        </Card>
        </motion.div>
      </motion.div>
    </div>
  );
};

export default LoginForm;
