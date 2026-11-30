import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/useContextHooks';
import { useNavigate } from 'react-router-dom';
import {
  LogIn,
  UserPlus,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  ChevronRight,
  Briefcase,
  Loader
} from 'lucide-react';
import { authAPI } from '../services/api';

const Auth = () => {
  const { login, commitLogin, loading } = useAuth();
  const navigate = useNavigate();

  // Tab state: 'signin' | 'register'
  const [mode, setMode] = useState('signin');

  // Sign In states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Register states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState('customer');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');

  // Feedback states
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Forgot password states
  const [showFP, setShowFP] = useState(false);
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpNew, setFpNew] = useState('');
  const [fpConfirm, setFpConfirm] = useState('');
  const [fpStep, setFpStep] = useState('email'); // 'email' | 'reset'

  // Only roles the dashboard/API authorizes are offered here. Owner and manager
  // accounts are created by an existing owner from the admin side.
  const roleOptions = [
    { value: 'customer', label: 'Customer' },
    { value: 'waiter',   label: 'Waiter' },
    { value: 'chef',     label: 'Chef' },
    { value: 'delivery', label: 'Rider' },
  ];

  // Redirect user based on returned role after login
  const redirectByRole = (userRole) => {
    if (['rider', 'delivery'].includes(userRole)) {
      navigate('/rider');
    } else if (['owner', 'manager', 'waiter', 'chef'].includes(userRole)) {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
  };

  const handleModeSwitch = (newMode) => {
    setMode(newMode);
    setError('');
    setMsg('');
    setShowFP(false);
    setOtpSent(false);
  };

  // ── SIGN IN HANDLER ──
  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Email is required');
    if (!password.trim()) return setError('Password is required');

    const result = await login(email.trim(), password);
    if (!result.success) {
      setError('Invalid credentials. Please check your email and password.');
      return;
    }

    commitLogin(result.user, result.token);
    redirectByRole(result.user?.role);
  };

  // ── REGISTER: SEND OTP ──
  const handleSendRegisterOTP = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');

    if (!firstName.trim()) return setError('First name is required');
    if (!regEmail.trim()) return setError('Email is required');
    if (!mobile.trim()) return setError('Mobile number is required');
    if (regPassword.length < 6) return setError('Password must be at least 6 characters');

    setBusy(true);
    try {
      await authAPI.sendRegisterOTP({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: regEmail.trim(),
        mobile: mobile.trim(),
        role,
        password: regPassword,
      });
      setOtpSent(true);
      setMsg(`OTP sent to ${regEmail.trim()}. Please verify to complete registration.`);
    } catch (err) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  // ── REGISTER: VERIFY OTP ──
  const handleVerifyRegisterOTP = async (e) => {
    e.preventDefault();
    setError('');
    if (!otp.trim()) return setError('Please enter the OTP');

    setBusy(true);
    try {
      const res = await authAPI.verifyRegisterOTP({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: regEmail.trim(),
        mobile: mobile.trim(),
        role,
        password: regPassword,
        otp: otp.trim(),
      });
      if (res?.token && res?.user) {
        commitLogin(res.user, res.token);
        redirectByRole(res.user.role);
      } else {
        setMsg('Account created! Please sign in.');
        handleModeSwitch('signin');
      }
    } catch (err) {
      setError(err.message || 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  };

  // ── FORGOT PASSWORD HANDLERS ──
  const handleSendFpOTP = async () => {
    setError('');
    setMsg('');
    if (!fpEmail.trim()) return setError('Enter your registered email');
    setBusy(true);
    try {
      await authAPI.forgotPasswordOTP(fpEmail.trim());
      setFpStep('reset');
      setMsg(`OTP sent to ${fpEmail.trim()}`);
    } catch (err) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleResetFpPass = async (e) => {
    e.preventDefault();
    setError('');
    if (!fpOtp.trim()) return setError('Enter the OTP');
    if (fpNew.length < 6) return setError('Password must be at least 6 characters');
    if (fpNew !== fpConfirm) return setError('Passwords do not match');

    setBusy(true);
    try {
      await authAPI.resetPasswordOTP({
        email: fpEmail.trim(),
        otp: fpOtp.trim(),
        new_password: fpNew,
      });
      setMsg('Password updated! You can now sign in.');
      setShowFP(false);
      setFpStep('email');
      setFpOtp('');
      setFpNew('');
      setFpConfirm('');
    } catch (err) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-900 p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Brand Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black tracking-tight mb-1.5">
            <span className="text-amber-500">BIRYANI</span>
            <span className="text-gray-900">BOX</span>
          </h1>
          <p className="text-gray-500 text-sm font-medium">
            {mode === 'signin' ? 'Welcome back!' : 'Create your account'}
          </p>
        </div>

        {/* Main White Card */}
        <div className="bg-white border border-gray-200 rounded-3xl shadow-sm p-7">
          {/* Sign In / Register Switcher */}
          <div className="grid grid-cols-2 bg-gray-100 border border-gray-200 rounded-2xl p-1.5 mb-7">
            <button
              type="button"
              onClick={() => handleModeSwitch('signin')}
              className={`flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all ${
                mode === 'signin'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <LogIn size={15} />
              Sign In
            </button>

            <button
              type="button"
              onClick={() => handleModeSwitch('register')}
              className={`flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all ${
                mode === 'register'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <UserPlus size={15} />
              Register
            </button>
          </div>

          {/* Alerts */}
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-600 text-xs font-semibold">
              {error}
            </div>
          )}
          {msg && (
            <div className="mb-5 p-3.5 bg-green-50 border border-green-200 rounded-2xl text-green-700 text-xs font-semibold">
              {msg}
            </div>
          )}

          {/* ── SIGN IN FORM ── */}
          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Email
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    autoComplete="email"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Password
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-11 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
              >
                <LogIn size={16} />
                {loading ? 'Signing In…' : 'Sign In'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowFP((p) => !p);
                  setError('');
                  setMsg('');
                }}
                className="w-full text-center text-[11px] text-gray-500 hover:text-amber-600 font-bold uppercase tracking-wider transition-colors pt-1"
              >
                Forgot Password?
              </button>
            </form>
          )}

          {/* ── FORGOT PASSWORD PANEL ── */}
          {mode === 'signin' && showFP && (
            <div className="mt-5 bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-700">
                  Reset Password
                </h3>
                <button
                  type="button"
                  onClick={() => setShowFP(false)}
                  className="text-gray-400 hover:text-gray-700 text-xs"
                >
                  ✕
                </button>
              </div>

              {fpStep === 'email' ? (
                <div className="space-y-3">
                  <input
                    type="email"
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    placeholder="Enter your registered email"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSendFpOTP}
                    className="w-full py-3 bg-amber-50 border border-amber-300 text-amber-700 font-bold text-xs uppercase tracking-wider rounded-xl hover:bg-amber-100 transition-all flex items-center justify-center gap-2"
                  >
                    {busy ? <Loader size={14} className="animate-spin" /> : <Mail size={14} />}
                    {busy ? 'Sending…' : 'Send OTP'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetFpPass} className="space-y-3">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={fpOtp}
                    onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit OTP"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-center tracking-widest font-bold text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={fpNew}
                    onChange={(e) => setFpNew(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={fpConfirm}
                    onChange={(e) => setFpConfirm(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
                  >
                    {busy ? 'Updating…' : 'Reset Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ── REGISTER FORM ── */}
          {mode === 'register' && (
            <form
              onSubmit={otpSent ? handleVerifyRegisterOTP : handleSendRegisterOTP}
              className="space-y-4"
            >
              {/* First Name & Last Name */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Anjali"
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Sharma"
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Email
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Mobile Number */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Mobile Number *
                </label>
                <div className="relative">
                  <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+91 98765 43210"
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Registering As (Role Dropdown) */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Register As *
                </label>
                <div className="relative">
                  <Briefcase size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-gray-900 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  >
                    {roleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                  Password
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a password"
                    disabled={otpSent}
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-11 pr-11 py-3.5 text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-amber-500 transition-all disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass((p) => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showRegPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* OTP Input (shown after OTP is sent) */}
              {otpSent && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 block">
                    Enter 6-Digit OTP *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter OTP"
                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3.5 text-sm text-center tracking-widest font-bold text-gray-900 focus:bg-white focus:outline-none focus:border-amber-500 transition-all"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-2 shadow-sm"
              >
                <ChevronRight size={16} />
                {busy
                  ? 'Please wait…'
                  : otpSent
                  ? 'Verify & Complete Registration'
                  : 'Send OTP'}
              </button>
            </form>
          )}
        </div>
        {/* Note: "Staff? Staff login here" section completely removed */}
      </motion.div>
    </div>
  );
};

export default Auth;