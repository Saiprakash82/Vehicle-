import { useState } from 'react';
import { X, Shield, User, KeyRound, Play } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import type { AuthStatus, AuthUser } from '../types';

interface AuthModalProps {
  authStatus: AuthStatus;
  initialMode?: 'admin' | 'client-login' | 'client-register';
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

function formatIndianPlateInput(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = cleaned.match(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  }
  return raw.toUpperCase().replace(/\s+/g, '-');
}

export function AuthModal({ authStatus, initialMode, onClose, onAuthenticated }: AuthModalProps) {
  const defaultTab = initialMode || 'admin';
  const [tab, setTab] = useState<'admin' | 'client-login' | 'client-register'>(defaultTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Client Registration Vehicle Fields (e.g. KA-06-SF-7865)
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<'CAR' | 'BIKE'>('CAR');
  const [vehicleBrand, setVehicleBrand] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');

  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<'ADMIN' | 'CLIENT' | null>(null);
  const [error, setError] = useState('');

  async function handleDemoLogin(role: 'ADMIN' | 'CLIENT') {
    setError('');
    setDemoLoading(role);
    try {
      const result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/demo', {
        method: 'POST',
        body: { role },
      });
      setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setDemoLoading(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let result: { token: string; user: AuthUser };

      if (tab === 'admin') {
        if (authStatus.requiresFirstRunClaim) {
          result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin/claim', {
            method: 'POST',
            body: { name, email, phone, password },
          });
        } else {
          result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin/login', {
            method: 'POST',
            body: { email, password },
          });
        }
      } else if (tab === 'client-register') {
        const formattedPlate = vehicleNumber.trim() ? formatIndianPlateInput(vehicleNumber) : '';
        result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/client/register', {
          method: 'POST',
          body: {
            name,
            email,
            phone,
            password,
            vehicleNumber: formattedPlate,
            vehicleType,
            vehicleBrand,
            vehicleModel,
          },
        });
      } else {
        result = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/client/login', {
          method: 'POST',
          body: { email, password },
        });
      }

      setAuthToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-display text-xl font-bold text-[#11161C] dark:text-[#F1F5F9]">HORNET95 Access</h2>
            <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
              Workshop console, vehicle owner portal &amp; instant demo access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 text-[#667085] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {/* Instant Demo Access Strip */}
          <div className="px-6 pt-5 pb-3 border-b border-[#EEF1F4] dark:border-[#242E3B] bg-[#F8F9FA] dark:bg-[#0F141B]">
            <div className="text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-2.5">
              Quick Demo Access
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={demoLoading !== null || authStatus.demoAdminAvailable === false}
                onClick={() => handleDemoLogin('ADMIN')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#11161C] dark:bg-[#D9531E] hover:bg-[#232C36] dark:hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {demoLoading === 'ADMIN' ? 'Opening...' : 'Demo Admin'}
              </button>
              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => handleDemoLogin('CLIENT')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-white dark:bg-[#1A222C] border border-[#D0D5DD] dark:border-[#2E3A4A] hover:bg-[#F2F4F7] dark:hover:bg-[#222C38] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {demoLoading === 'CLIENT' ? 'Opening...' : 'Demo Client'}
              </button>
            </div>
            <p className="text-[11px] text-[#667085] dark:text-[#8492A6] mt-2">
              {authStatus.demoAdminAvailable === false
                ? 'Admin password is active; use Demo Client or sign in below.'
                : 'Explore full Workshop Admin or pre-linked Client Portal (KA-01-MJ-8842) in one click.'}
            </p>
          </div>

          {/* Segmented Control Tabs */}
          <div className="px-6 pt-4">
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F4F7] dark:bg-[#0F141B] rounded-md">
              <button
                type="button"
                onClick={() => {
                  setTab('admin');
                  setError('');
                }}
                className={`px-2 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'admin'
                    ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                    : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
                }`}
              >
                {authStatus.requiresFirstRunClaim ? 'Admin Setup' : 'Admin Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('client-login');
                  setError('');
                }}
                className={`px-2 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'client-login'
                    ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                    : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
                }`}
              >
                Client Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('client-register');
                  setError('');
                }}
                className={`px-2 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'client-register'
                    ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                    : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
                }`}
              >
                Client Sign Up
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {tab === 'admin' && authStatus.requiresFirstRunClaim && (
              <div className="bg-[#FFF7ED] dark:bg-[#2A1A10] border border-[#FED7AA] dark:border-[#6B3312] rounded-md p-3.5 text-xs text-[#9A3412] dark:text-[#FDBA74] leading-relaxed">
                <div className="font-semibold flex items-center gap-1.5 mb-1">
                  <Shield className="w-3.5 h-3.5" />
                  Claim Permanent Administrator Password
                </div>
                Use Demo Admin above to explore right away, or set your own admin email &amp; password (8+ chars) below to lock down production access.
              </div>
            )}

            {tab === 'admin' && !authStatus.requiresFirstRunClaim && authStatus.envPasscodeActive && (
              <div className="bg-[#F8F9FA] dark:bg-[#1A222C] border border-[#E2E6EA] dark:border-[#242E3B] rounded-md p-3 text-xs text-[#475467] dark:text-[#CBD5E1] flex items-start gap-2">
                <KeyRound className="w-4 h-4 text-[#11161C] dark:text-white shrink-0 mt-0.5" />
                <span>Enter the workshop administrator passcode configured in server environment settings.</span>
              </div>
            )}

            {tab === 'client-register' && (
              <div className="bg-[#F8F9FA] dark:bg-[#1A222C] border border-[#E2E6EA] dark:border-[#242E3B] rounded-md p-3 text-xs text-[#475467] dark:text-[#CBD5E1] flex items-start gap-2">
                <User className="w-4 h-4 text-[#11161C] dark:text-white shrink-0 mt-0.5" />
                <span>Register your owner account along with your vehicle number (e.g. KA-06-SF-7865) to book slots right away.</span>
              </div>
            )}

            {error && (
              <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                {error}
              </div>
            )}

            {((tab === 'admin' && authStatus.requiresFirstRunClaim) || tab === 'client-register') && (
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tab === 'admin' ? 'Workshop Manager Name' : 'e.g. Sai Prakash'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
                />
              </div>
            )}

            {!(tab === 'admin' && authStatus.envPasscodeActive) && (
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tab === 'admin' ? 'admin@hornet95.in' : 'owner@example.com'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
                />
              </div>
            )}

            {((tab === 'admin' && authStatus.requiresFirstRunClaim) || tab === 'client-register') && (
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  required={tab === 'client-register'}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">
                {tab === 'admin' && authStatus.envPasscodeActive ? 'Admin Passcode' : 'Password'}
              </label>
              <input
                type="password"
                required
                minLength={tab === 'admin' && authStatus.requiresFirstRunClaim ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tab === 'admin' && authStatus.requiresFirstRunClaim ? 'Minimum 8 characters' : 'Enter password'}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
              />
            </div>

            {tab === 'client-register' && (
              <div className="pt-3 border-t border-[#EEF1F4] dark:border-[#242E3B] space-y-3">
                <div className="text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9]">
                  Vehicle Details (Optional — Register Immediately)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#344054] dark:text-[#CBD5E1] mb-1">
                      Vehicle Number
                    </label>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                      onBlur={() => {
                        if (vehicleNumber.trim()) {
                          setVehicleNumber(formatIndianPlateInput(vehicleNumber));
                        }
                      }}
                      placeholder="KA-06-SF-7865"
                      className="w-full px-3 py-2 text-sm font-mono uppercase bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#344054] dark:text-[#CBD5E1] mb-1">
                      Vehicle Class
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as 'CAR' | 'BIKE')}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    >
                      <option value="CAR">Car</option>
                      <option value="BIKE">Bike / Motorcycle</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#344054] dark:text-[#CBD5E1] mb-1">
                      Brand
                    </label>
                    <input
                      type="text"
                      value={vehicleBrand}
                      onChange={(e) => setVehicleBrand(e.target.value)}
                      placeholder="e.g. Honda"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#344054] dark:text-[#CBD5E1] mb-1">
                      Model
                    </label>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="e.g. Hornet 2.0 / City"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#667085] dark:text-[#8492A6]">
                  Format example: <span className="font-mono">KA-06-SF-7865</span> (auto-formatted on blur).
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || demoLoading !== null}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Verifying...'
                : tab === 'admin' && authStatus.requiresFirstRunClaim
                  ? 'Claim Admin Access & Enter Console'
                  : tab === 'admin'
                    ? 'Sign In as Workshop Admin'
                    : tab === 'client-register'
                      ? 'Create Client Account'
                      : 'Sign In to Client Portal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
