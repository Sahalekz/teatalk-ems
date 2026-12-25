import React, { useState } from 'react';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { signInUser } from '../lib/store';
import { UserProfile } from '../types';

export const LoginView: React.FC<{ onAuthenticated: (user: UserProfile) => void }> = ({
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signInUser(email, password);
      if (res.error || !res.user) {
        setError(res.error || 'Unable to sign in');
      } else {
        onAuthenticated(res.user);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl border border-[#EAE2D8] shadow-lg overflow-hidden">
        {/* Top Accent Bar */}
        <div className="h-1.5 bg-gradient-to-r from-[#3D0603] via-[#F9B128] to-[#3D0603]" />

        <div className="p-8">
          <div className="flex flex-col items-center mb-6">
            <img
              src="/teatalk-logo.png"
              alt="Teatalk"
              className="w-24 h-24 object-contain select-none"
            />
            <h1 className="text-xl font-bold text-[#3D0603] mt-2">Sign in</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A2B26] mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9E8B84] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@teatalk.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#DFD5C8] bg-[#FCF9F4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F9B128]/35 focus:border-[#3D0603] transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A2B26] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9E8B84] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-[#DFD5C8] bg-[#FCF9F4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F9B128]/35 focus:border-[#3D0603] transition"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-[#F9B128] text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer shadow-sm"
            >
              {loading ? 'Signing in...' : 'Sign in'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
