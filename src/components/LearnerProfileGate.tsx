import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  MailCheck,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  generateStrongPasswordSuggestion,
  inspectEmailAddressPolicy,
  PASSWORD_SUGGESTION_EXAMPLE,
  validateAuthCredentials,
} from '../lib/authPolicy';
import { BADGE_EMBLEM_IMAGE, PRESET_SCHOLAR_AVATARS } from '../data/companions';
import { postJsonWithRetry } from '../lib/apiClient';
import { formatFirebaseAuthError } from '../lib/cloudSync';
import { auth, type GoogleEmailOwnershipProof } from '../lib/firebase';
import { CitadelCore3DCanvas } from './CitadelCore3DCanvas';
import { compressImageFileToDataUrl, LearnerAvatar } from './LearnerAvatar';

type AuthFormMode = 'register' | 'login';

interface VerifiedGoogleEmailState {
  email: string;
  uid: string;
  idToken: string;
  mxHost?: string;
  isGoogleHosted?: boolean;
}

interface LearnerProfileGateProps {
  onSubmitProfile: (
    displayName: string,
    email: string,
    photoURL?: string,
    sessionToken?: string,
    isNewAccount?: boolean,
    verifiedMeta?: { emailVerified?: boolean; googleUid?: string }
  ) => void;
  onGoogleSignIn: () => Promise<void>;
  onVerifyEmailWithGoogle: (expectedEmail: string) => Promise<GoogleEmailOwnershipProof>;
  onCancelEmailVerification?: () => void;
  googleLoading: boolean;
  authError: string | null;
  lastSignedOutNotice?: string | null;
}

export function LearnerProfileGate({
  onSubmitProfile,
  onGoogleSignIn,
  onVerifyEmailWithGoogle,
  onCancelEmailVerification,
  googleLoading,
  authError,
  lastSignedOutNotice,
}: LearnerProfileGateProps) {
  const [authMode, setAuthMode] = useState<AuthFormMode>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [photoURL, setPhotoURL] = useState<string>(PRESET_SCHOLAR_AVATARS[0].src);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [emailError, setEmailError] = useState<string | undefined>();
  const [suggestedEmail, setSuggestedEmail] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [verifiedEmailState, setVerifiedEmailState] = useState<VerifiedGoogleEmailState | null>(
    null
  );
  const [mismatchProof, setMismatchProof] = useState<{
    typedEmail: string;
    proof: GoogleEmailOwnershipProof;
  } | null>(null);
  const [explodedPreview, setExplodedPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedInputEmail = email.trim().toLowerCase();
  const isCurrentEmailGoogleVerified = Boolean(
    verifiedEmailState && verifiedEmailState.email === normalizedInputEmail
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPhotoURL(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const resetEmailVerification = () => {
    setVerifiedEmailState(null);
    setMismatchProof(null);
    onCancelEmailVerification?.();
  };

  const handleSwitchMode = (nextMode: AuthFormMode) => {
    setAuthMode(nextMode);
    setNameError(undefined);
    setEmailError(undefined);
    setSuggestedEmail(undefined);
    setPasswordError(undefined);
    setServerError(null);
    setMismatchProof(null);
  };

  const handleVerifyTypedEmailWithGoogle = async (overrideEmail?: string) => {
    if (verifyingEmail || submitting || googleLoading) return;
    const candidate = (overrideEmail ?? email).trim();
    setEmailError(undefined);
    setSuggestedEmail(undefined);
    setServerError(null);
    setMismatchProof(null);

    const policy = inspectEmailAddressPolicy(candidate);
    if (!policy.valid) {
      setEmailError(policy.reason);
      setSuggestedEmail(policy.suggestedEmail);
      return;
    }

    setVerifyingEmail(true);
    try {
      // Step 1: Real server-side DNS MX + Google DNS verification before opening Google Auth
      const domainRes = await postJsonWithRetry<{
        ok?: boolean;
        deliverable?: boolean;
        isGoogleHosted?: boolean;
        normalizedEmail?: string;
        mxHost?: string;
        suggestedEmail?: string;
        alreadyRegistered?: boolean;
        error?: string;
      }>(
        '/api/auth/verify-email-domain',
        { email: candidate },
        { maxRetries: 1, retryDelayMs: 400 }
      );

      const domainData = domainRes.data || {};
      if (!domainRes.ok || !domainData.ok) {
        setEmailError(
          domainData.error ||
            domainRes.errorMessage ||
            'This email domain could not be verified as a real mail server.'
        );
        if (domainData.suggestedEmail) {
          setSuggestedEmail(domainData.suggestedEmail);
        }
        return;
      }

      if (domainData.alreadyRegistered) {
        setEmailError(
          'An account with this verified email already exists. Switch to Sign In and enter your password.'
        );
        return;
      }

      // Step 2: Real Google Sign-In cryptographic email ownership verification
      const proof = await onVerifyEmailWithGoogle(policy.normalizedEmail);
      if (!proof.emailVerified) {
        setEmailError('Google has not verified this email address yet.');
        return;
      }

      if (proof.email !== policy.normalizedEmail) {
        setMismatchProof({ typedEmail: policy.normalizedEmail, proof });
        setEmailError(
          `Email mismatch: you entered "${policy.normalizedEmail}", but Google verified "${proof.email}".`
        );
        return;
      }

      setEmail(proof.email);
      if (!displayName.trim() && proof.displayName) {
        setDisplayName(proof.displayName);
      }
      if (photoURL === PRESET_SCHOLAR_AVATARS[0].src && proof.photoURL) {
        setPhotoURL(proof.photoURL);
      }
      setVerifiedEmailState({
        email: proof.email,
        uid: proof.uid,
        idToken: proof.idToken,
        mxHost: domainData.mxHost,
        isGoogleHosted: Boolean(domainData.isGoogleHosted),
      });
    } catch (err) {
      setServerError(formatFirebaseAuthError(err));
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleAdoptVerifiedGoogleEmail = () => {
    if (!mismatchProof) return;
    const { proof } = mismatchProof;
    setEmail(proof.email);
    if (!displayName.trim() && proof.displayName) {
      setDisplayName(proof.displayName);
    }
    if (photoURL === PRESET_SCHOLAR_AVATARS[0].src && proof.photoURL) {
      setPhotoURL(proof.photoURL);
    }
    setVerifiedEmailState({
      email: proof.email,
      uid: proof.uid,
      idToken: proof.idToken,
      isGoogleHosted: true,
    });
    setMismatchProof(null);
    setEmailError(undefined);
    setSuggestedEmail(undefined);
    setServerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || verifyingEmail) return;
    setServerError(null);

    const check = validateAuthCredentials({
      mode: authMode,
      displayName,
      email,
      password,
    });
    setNameError(check.nameError);
    setEmailError(check.emailError);
    setSuggestedEmail(check.suggestedEmail);
    setPasswordError(check.passwordError);
    if (!check.valid) return;

    if (authMode === 'register' && !isCurrentEmailGoogleVerified) {
      await handleVerifyTypedEmailWithGoogle();
      return;
    }

    setSubmitting(true);
    try {
      // Refresh Google ID token right before registering so even multi-hour pauses on the gate never fail with an expired JWT
      let freshGoogleIdToken = verifiedEmailState?.idToken;
      if (
        authMode === 'register' &&
        verifiedEmailState &&
        auth.currentUser &&
        auth.currentUser.uid === verifiedEmailState.uid
      ) {
        try {
          freshGoogleIdToken = await auth.currentUser.getIdToken(true);
        } catch {
          // Fallback to existing token if offline refresh fails
        }
      }

      const response = await postJsonWithRetry<{
        ok?: boolean;
        error?: string;
        suggestedEmail?: string;
        displayName?: string;
        email?: string;
        emailVerified?: boolean;
        googleUid?: string;
        token?: string;
        isNewAccount?: boolean;
      }>(
        '/api/auth/authenticate',
        {
          mode: authMode,
          displayName: displayName.trim(),
          email: email.trim(),
          password,
          ...(authMode === 'register' && freshGoogleIdToken
            ? { googleIdToken: freshGoogleIdToken }
            : {}),
        },
        { maxRetries: 1, retryDelayMs: 600 }
      );

      const data = response.data || {};
      if (!response.ok || !data.ok || !data.email || !data.displayName) {
        if (data.suggestedEmail) {
          setSuggestedEmail(data.suggestedEmail);
        }
        setServerError(
          response.errorMessage ||
            data.error ||
            'Authentication failed. Please check your email and password.'
        );
        return;
      }

      onSubmitProfile(
        data.displayName,
        data.email,
        authMode === 'register' ? photoURL || undefined : undefined,
        data.token,
        Boolean(data.isNewAccount),
        {
          emailVerified: Boolean(data.emailVerified),
          googleUid: data.googleUid || verifiedEmailState?.uid,
        }
      );
    } catch {
      setServerError('Unable to reach authentication service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const combinedError = serverError || authError;

  return (
    <div
      className="min-h-screen relative flex items-center justify-center overflow-x-clip bg-[#071535] px-4 py-6 sm:py-8"
      data-testid="learner-profile-gate"
    >
      {/* Live Interactive Pure Organic 3D Citadel Core Stage */}
      <div className="absolute inset-0 z-0">
        <CitadelCore3DCanvas
          progress={explodedPreview ? 0.68 : 0.1}
          subjectOffsetX={-2.25}
          explodeOverride={explodedPreview ? 1 : 0}
          interactiveParallax
        />
      </div>

      <div
        className="absolute inset-0 z-[1] pointer-events-none bg-gradient-to-b lg:bg-gradient-to-r from-[#050E26]/62 via-[#071535]/44 to-[#050E26]/92"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left: Live 3D Organic Showcase Framing + Editorial Identity */}
        <div className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-7 md:p-8 rounded-2xl border border-[#365CA3]/75 bg-[#071535]/52 shadow-[0_22px_50px_rgba(3,9,26,0.52),inset_0_1px_0_rgba(255,255,255,0.12)]">
          <div className="space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <img
                  src={BADGE_EMBLEM_IMAGE}
                  alt="Astralis crest"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-[#A8E27C]"
                />
                <div>
                  <p className="font-mono text-xs tracking-[0.22em] text-[#A8E27C] uppercase">
                    ASTRALIS · 2026
                  </p>
                  <p className="font-yuga-display text-2xl text-[#F3F1E2] leading-none mt-0.5">
                    TEACH, DON’T TELL
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExplodedPreview((prev) => !prev)}
                data-testid="gate-3d-explode-toggle"
                className={`px-3 py-1.5 rounded-xl font-mono text-[11px] uppercase tracking-wider border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  explodedPreview
                    ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                    : 'bg-[#0B1F4B]/90 text-[#F3F1E2] border-[#5BA4F5] hover:border-[#A8E27C]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{explodedPreview ? 'Assemble 3D Core' : 'Explode 3D Layers'}</span>
              </button>
            </div>

            <div className="space-y-2.5 sm:space-y-3 pt-1">
              <h1 className="text-4xl sm:text-5xl md:text-6xl leading-[0.93] text-[#F3F1E2] [text-wrap:balance] drop-shadow-[0_6px_18px_rgba(3,9,26,0.85)]">
                Enter the Algorithmic Sky Citadel.
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-[#D7E2FA] leading-relaxed max-w-md">
                Authenticate with your Google-verified email to unlock the 3D Binary Search Lab,
                Interactive Reels &amp; Video Lessons, Socratic AI Mentor, and live Cloud Progress
                Analytics.
              </p>
            </div>
          </div>

          <div className="my-5 lg:my-8 min-h-[72px] lg:min-h-[110px] flex items-end justify-between gap-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A8E27C]">
              {explodedPreview
                ? '4-Layer Exploded View · Socratic · O(log n) · 3D Lab · Analytics'
                : 'Move cursor to orbit 3D core · Click Explode 3D Layers'}
            </div>
          </div>

          <div className="space-y-4">
            <div className="border-t border-[#2B4C8A]/80 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#D7E2FA]">
              <div className="space-y-1">
                <p className="font-mono text-[#A8E27C] tracking-wider uppercase">
                  01. Google-Verified Emails
                </p>
                <p className="leading-relaxed">
                  Every registration checks live DNS mail records and verifies email ownership via
                  Google — blocking fake, typo, or disposable addresses.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[#5BA4F5] tracking-wider uppercase">
                  02. Zero Cross-User Leak
                </p>
                <p className="leading-relaxed">
                  Salted server-side password hashing and owner-only Firestore rules isolate every
                  learner&rsquo;s XP, badges, and AI Tutor history.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#2B4C8A]/70 flex items-center gap-2 text-xs font-mono text-[#A7B6D6]">
              <ShieldCheck className="w-4 h-4 text-[#A8E27C] shrink-0" />
              <span>Google JWT &amp; DNS MX verified · Salted scrypt passwords</span>
            </div>
          </div>
        </div>

        {/* Right: Google-Verified Account Creation / Sign In + Google Auth */}
        <div className="lg:col-span-6 rounded-2xl bg-gradient-to-b from-[#132E6B]/95 to-[#0A1C44]/97 border border-[#3B64B3]/80 p-6 sm:p-7 md:p-8 flex flex-col justify-between shadow-[0_24px_56px_rgba(3,9,26,0.72),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs tracking-[0.2em] text-[#A8E27C] uppercase">
                  Verified Learner Pass
                </p>
                <h2 className="text-3xl sm:text-4xl text-[#F3F1E2] mt-1">
                  {authMode === 'register' ? 'Create Learner Account' : 'Sign In to Astralis'}
                </h2>
              </div>

              {/* Mode Toggle: Create Account vs Sign In */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="inline-flex rounded-xl border border-[#365CA3] bg-[#071535] p-1 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  onClick={() => handleSwitchMode('register')}
                  data-testid="auth-tab-register"
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => handleSwitchMode('login')}
                  data-testid="auth-tab-login"
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {lastSignedOutNotice && (
              <div
                role="status"
                className="rounded-xl bg-[#071535] border border-[#5BA4F5] px-4 py-3 text-xs text-[#F3F1E2] leading-relaxed"
              >
                {lastSignedOutNotice}
              </div>
            )}

            {combinedError && (
              <div
                role="alert"
                data-testid="auth-form-error"
                className="rounded-xl bg-[#3B1221] border border-[#F87171] px-4 py-3 text-xs text-[#FECACA] leading-relaxed font-medium"
              >
                {combinedError}
              </div>
            )}

            {/* Google Authentication button */}
            <button
              type="button"
              data-testid="gate-google-signin-btn"
              onClick={onGoogleSignIn}
              disabled={googleLoading || submitting || verifyingEmail}
              className="w-full rounded-xl flex items-center justify-center gap-3 px-5 py-3 bg-[#F5F3E7] text-[#0B1F4B] border border-[#D4CEB7] font-semibold text-sm hover:bg-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-60 shadow-[0_10px_22px_rgba(3,9,26,0.38)]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>
                {googleLoading
                  ? 'Connecting Google Account...'
                  : 'Continue with Google (Verified Cloud Sync)'}
              </span>
            </button>

            <div className="flex items-center gap-3 text-xs font-mono text-[#A7B6D6]">
              <span className="h-px flex-1 bg-[#2B4C8A]" />
              <span>
                {authMode === 'register'
                  ? 'OR REGISTER WITH VERIFIED EMAIL'
                  : 'OR SIGN IN WITH EMAIL & PASSWORD'}
              </span>
              <span className="h-px flex-1 bg-[#2B4C8A]" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {authMode === 'register' && (
                <>
                  {/* Learner Profile Photo Picker & Uploader */}
                  <div className="rounded-xl bg-[#071535]/90 border border-[#2B4C8A] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <LearnerAvatar
                          identity={{ displayName: displayName || 'Learner', photoURL }}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2]">
                            Learner Profile Photo
                          </p>
                          <p className="text-[11px] text-[#A7B6D6] truncate">
                            Upload photo or choose a 3D avatar
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="profile-photo-upload-btn"
                        className="px-3 py-1.5 rounded-lg bg-[#112A60] hover:bg-[#1B3C82] border border-[#3B64B3] hover:border-[#A8E27C] font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#A8E27C]" />
                        <span>Upload</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        aria-label="Upload learner profile photo"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      {PRESET_SCHOLAR_AVATARS.map((opt) => {
                        const isSelected = photoURL === opt.src;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPhotoURL(opt.src);
                              setPhotoError(null);
                            }}
                            aria-label={`Select avatar ${opt.label}`}
                            aria-pressed={isSelected}
                            className={`relative w-9 h-9 rounded-lg overflow-hidden border-2 cursor-pointer transition-transform ${
                              isSelected
                                ? 'border-[#A8E27C] scale-105'
                                : 'border-[#2B4C8A] opacity-75 hover:opacity-100 hover:border-[#5BA4F5]'
                            }`}
                          >
                            <img
                              src={opt.src}
                              alt={opt.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          </button>
                        );
                      })}
                      <span className="text-[11px] font-mono text-[#8DA2CB] ml-1 hidden sm:inline">
                        Preset 3D Avatars
                      </span>
                    </div>

                    {photoError && (
                      <p role="alert" className="text-xs text-[#FCA5A5]">
                        {photoError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="learner-name-input"
                      className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2] mb-1"
                    >
                      Learner Full Name *
                    </label>
                    <input
                      id="learner-name-input"
                      name="displayName"
                      type="text"
                      autoComplete="name"
                      required
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (nameError) setNameError(undefined);
                        if (serverError) setServerError(null);
                      }}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl bg-[#071535] border border-[#2B4C8A] px-4 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C]"
                    />
                    {nameError && (
                      <p role="alert" className="mt-1 text-xs text-[#FCA5A5]">
                        {nameError}
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Email Input + Live Google Email Verification Control */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="learner-email-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2]"
                  >
                    {authMode === 'register' ? 'Google-Verified Email *' : 'Registered Email *'}
                  </label>
                  {authMode === 'register' && isCurrentEmailGoogleVerified && (
                    <button
                      type="button"
                      onClick={resetEmailVerification}
                      className="text-[11px] font-mono text-[#5BA4F5] hover:text-[#A8E27C] underline underline-offset-2 cursor-pointer"
                    >
                      Change email
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="learner-email-input"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    readOnly={authMode === 'register' && isCurrentEmailGoogleVerified}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (verifiedEmailState && e.target.value.trim().toLowerCase() !== verifiedEmailState.email) {
                        resetEmailVerification();
                      }
                      if (emailError) setEmailError(undefined);
                      if (suggestedEmail) setSuggestedEmail(undefined);
                      if (mismatchProof) setMismatchProof(null);
                      if (serverError) setServerError(null);
                    }}
                    placeholder="name@gmail.com"
                    className={`flex-1 min-w-0 rounded-xl bg-[#071535] border px-4 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none ${
                      authMode === 'register' && isCurrentEmailGoogleVerified
                        ? 'border-[#A8E27C] bg-[#0B2A24]/70 cursor-default'
                        : 'border-[#2B4C8A] focus:border-[#A8E27C]'
                    }`}
                  />

                  {authMode === 'register' && !isCurrentEmailGoogleVerified && (
                    <button
                      type="button"
                      onClick={() => void handleVerifyTypedEmailWithGoogle()}
                      disabled={verifyingEmail || submitting || googleLoading}
                      data-testid="verify-email-google-btn"
                      className="px-3.5 py-2.5 rounded-xl bg-[#112A60] hover:bg-[#1B3C82] border border-[#5BA4F5] hover:border-[#A8E27C] text-[#F3F1E2] font-mono text-[11px] uppercase tracking-wider inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {verifyingEmail ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A8E27C]" />
                          <span>Checking...</span>
                        </>
                      ) : (
                        <>
                          <MailCheck className="w-3.5 h-3.5 text-[#A8E27C]" />
                          <span>Verify with Google</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Live Verified Status Badge */}
                {authMode === 'register' && isCurrentEmailGoogleVerified && (
                  <div
                    role="status"
                    data-testid="email-verified-badge"
                    className="mt-2 rounded-lg bg-[#0F2F24] border border-[#A8E27C]/70 px-3 py-2 flex items-center gap-2 text-[11px] font-mono text-[#A8E27C]"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Verified by Google ({verifiedEmailState?.email}) — real inbox ownership confirmed.
                    </span>
                  </div>
                )}

                {/* Email Error + One-Click Typo Fix or Verified Google Switch */}
                {emailError && (
                  <div role="alert" data-testid="email-validation-error" className="mt-1.5 space-y-1.5">
                    <p className="text-xs text-[#FCA5A5] leading-relaxed">{emailError}</p>

                    {suggestedEmail && (
                      <button
                        type="button"
                        data-testid="apply-suggested-email-btn"
                        onClick={() => {
                          setEmail(suggestedEmail);
                          setEmailError(undefined);
                          setSuggestedEmail(undefined);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#112A60] border border-[#A8E27C] text-[11px] font-mono text-[#A8E27C] hover:bg-[#1B3C82] cursor-pointer transition-colors"
                      >
                        <span>Use {suggestedEmail}</span>
                      </button>
                    )}

                    {mismatchProof && (
                      <div className="rounded-lg bg-[#0B1F4B] border border-[#5BA4F5]/70 p-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[#D7E2FA] inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                          Use your verified Google address instead?
                        </span>
                        <button
                          type="button"
                          data-testid="adopt-google-email-btn"
                          onClick={handleAdoptVerifiedGoogleEmail}
                          className="px-2.5 py-1 rounded-lg bg-[#A8E27C] text-[#0B1F4B] font-mono text-[11px] font-semibold cursor-pointer hover:bg-[#C2F09B] transition-colors"
                        >
                          Use {mismatchProof.proof.email}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="learner-password-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2]"
                  >
                    Account Password *
                  </label>
                  {authMode === 'register' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPassword(generateStrongPasswordSuggestion(displayName));
                        setShowPassword(true);
                        if (passwordError) setPasswordError(undefined);
                        if (serverError) setServerError(null);
                      }}
                      data-testid="suggest-password-btn"
                      className="text-[11px] font-mono text-[#A8E27C] hover:text-[#D9F99D] underline underline-offset-2 cursor-pointer transition-colors"
                    >
                      Suggest strong password
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="learner-password-input"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(undefined);
                      if (serverError) setServerError(null);
                    }}
                    placeholder={
                      authMode === 'register'
                        ? `e.g., ${PASSWORD_SUGGESTION_EXAMPLE}`
                        : 'Enter your account password'
                    }
                    className="w-full rounded-xl bg-[#071535] border border-[#2B4C8A] pl-4 pr-11 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8DA2CB] hover:text-[#A8E27C] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p role="alert" className="mt-1 text-xs text-[#FCA5A5]">
                    {passwordError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || verifyingEmail}
                data-testid="auth-submit-btn"
                className="w-full yuga-btn-lime px-6 py-3 font-mono text-sm font-semibold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : authMode === 'register' ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>
                      {isCurrentEmailGoogleVerified
                        ? 'Create Verified Account'
                        : 'Verify Email & Create Account'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#2B4C8A]/70 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A7B6D6]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              3D Lab · Interactive Reels · AI Tutor · Quizzes
            </span>
            <span className="font-mono text-[#A8E27C]">GOOGLE VERIFIED AUTH</span>
          </div>
        </div>
      </div>
    </div>
  );
}
