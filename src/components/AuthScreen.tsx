import React, { useEffect, useState } from 'react';
import {
  AuthCredential,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';

interface AuthScreenProps {
  pendingVerificationUser: User | null;
  onVerificationConfirmed: () => Promise<void>;
  onContinueAsGuest: () => void;
  onRegisterNicknameHint: (nickname: string) => void;
}

type AuthTab = 'login' | 'register';
type SubView = 'main' | 'forgot' | 'verify' | 'link_google';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  pendingVerificationUser,
  onVerificationConfirmed,
  onContinueAsGuest,
  onRegisterNicknameHint,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [subView, setSubView] = useState<SubView>(
    pendingVerificationUser ? 'verify' : 'main',
  );

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register state
  const [regNickname, setRegNickname] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);

  // Field-level & general errors
  const [regErrors, setRegErrors] = useState<{
    nickname?: string;
    email?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<
    'login' | 'register' | 'google' | 'forgot' | 'verify' | 'resend' | 'link' | null
  >(null);
  const submittingRef = React.useRef(false);

  // Brute-force cooldown state (client-side guard alongside Firebase Auth rate-limiting)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');

  // Google account-linking state
  const [pendingGoogleCred, setPendingGoogleCred] =
    useState<AuthCredential | null>(null);
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');

  useEffect(() => {
    if (pendingVerificationUser) {
      setSubView('verify');
    } else if (subView === 'verify') {
      setSubView('main');
    }
  }, [pendingVerificationUser, subView]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const id = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSeconds]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    setGeneralError(null);
    setInfoMessage(null);

    if (lockoutSeconds > 0) {
      setGeneralError(
        `Demasiados intentos fallidos. Espera ${lockoutSeconds} s antes de reintentar.`,
      );
      return;
    }

    const email = loginEmail.trim();
    if (!EMAIL_REGEX.test(email)) {
      setGeneralError('El correo no es válido.');
      return;
    }
    if (loginPassword.length === 0) {
      setGeneralError('Correo o contraseña incorrectos.');
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setBusyAction('login');
    try {
      await setPersistence(
        auth,
        keepSignedIn ? browserLocalPersistence : browserSessionPersistence,
      );
      const cred = await signInWithEmailAndPassword(auth, email, loginPassword);
      setFailedAttempts(0);

      if (!cred.user.emailVerified) {
        setSubView('verify');
      }
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/operation-not-allowed') {
        console.error(
          '[Firebase Auth] Proveedor Correo/Contraseña deshabilitado (auth/operation-not-allowed). Habilítalo en Firebase Console > Authentication > Sign-in method.',
          err,
        );
        setGeneralError(
          'El acceso por correo no está disponible por el momento. Inténtalo más tarde.',
        );
      } else if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/invalid-email') {
        setGeneralError('El correo no es válido.');
      } else if (code === 'auth/too-many-requests') {
        setLockoutSeconds(30);
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setLockoutSeconds(30);
          setGeneralError(
            'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
          );
        } else {
          setGeneralError('Correo o contraseña incorrectos.');
        }
      } else {
        console.error('[Firebase Auth] Error al iniciar sesión:', err);
        setGeneralError('Correo o contraseña incorrectos.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;

    setGeneralError(null);
    setInfoMessage(null);

    const nick = regNickname.trim();
    const email = regEmail.trim();
    const errs: typeof regErrors = {};

    if (nick.length < 2 || nick.length > 32) {
      errs.nickname = 'El nickname debe tener entre 2 y 32 caracteres.';
    }
    if (!EMAIL_REGEX.test(email)) {
      errs.email = 'El correo no es válido.';
    }
    if (regPassword.length < 8) {
      errs.password = 'La contraseña debe tener al menos 8 caracteres.';
    }
    if (regConfirm !== regPassword) {
      errs.confirm = 'Las contraseñas no coinciden.';
    }

    setRegErrors(errs);
    if (Object.keys(errs).length > 0) return;

    submittingRef.current = true;
    setBusy(true);
    setBusyAction('register');
    try {
      await setPersistence(auth, browserLocalPersistence);
      onRegisterNicknameHint(nick);
      const cred = await createUserWithEmailAndPassword(auth, email, regPassword);
      await updateProfile(cred.user, { displayName: nick });
      await sendEmailVerification(cred.user);
      setInfoMessage(
        `Enviamos un enlace de confirmación a ${email}. Ábrelo para activar tu cuenta.`,
      );
      setSubView('verify');
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/email-already-in-use') {
        setRegErrors({ email: 'Este correo ya está registrado.' });
      } else if (code === 'auth/invalid-email') {
        setRegErrors({ email: 'El correo no es válido.' });
      } else if (code === 'auth/weak-password') {
        setRegErrors({
          password: 'La contraseña debe tener al menos 6 caracteres.',
        });
      } else if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/too-many-requests') {
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else if (code === 'auth/operation-not-allowed') {
        console.error(
          '[Firebase Auth] Proveedor Correo/Contraseña deshabilitado (auth/operation-not-allowed). Habilítalo en Firebase Console > Authentication > Sign-in method.',
          err,
        );
        setGeneralError(
          'El registro por correo no está disponible por el momento. Inténtalo más tarde.',
        );
      } else {
        console.error('[Firebase Auth] Error al registrar cuenta:', err);
        setGeneralError('No se pudo crear la cuenta. Inténtalo de nuevo.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleGoogleSignIn = async () => {
    if (submittingRef.current || busy) return;
    setGeneralError(null);
    setInfoMessage(null);
    submittingRef.current = true;
    setBusy(true);
    setBusyAction('google');
    try {
      await setPersistence(
        auth,
        keepSignedIn ? browserLocalPersistence : browserSessionPersistence,
      );
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/account-exists-with-different-credential') {
        const cred = GoogleAuthProvider.credentialFromError(err as never);
        const existingEmail =
          (err as { customData?: { email?: string } }).customData?.email ?? '';
        if (cred && existingEmail) {
          setPendingGoogleCred(cred);
          setLinkEmail(existingEmail);
          setLinkPassword('');
          setSubView('link_google');
          setInfoMessage(
            `El correo ${existingEmail} ya tiene una cuenta registrada. Ingresa tu contraseña una vez para vincular Google a la misma cuenta.`,
          );
          return;
        }
      }
      if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/too-many-requests') {
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setGeneralError('Inicio de sesión con Google cancelado.');
      } else if (code === 'auth/popup-blocked') {
        setGeneralError(
          'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta nuevamente.',
        );
      } else {
        console.error('[Firebase Auth] Error en Google Sign-In:', err);
        setGeneralError('No se pudo iniciar sesión con Google.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleLinkGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;
    if (!pendingGoogleCred || !linkEmail) return;
    setGeneralError(null);
    submittingRef.current = true;
    setBusy(true);
    setBusyAction('link');
    try {
      const userCred = await signInWithEmailAndPassword(
        auth,
        linkEmail,
        linkPassword,
      );
      await linkWithCredential(userCred.user, pendingGoogleCred);
      await userCred.user.reload();
      await onVerificationConfirmed();
      setPendingGoogleCred(null);
      setSubView('main');
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/too-many-requests') {
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else {
        setGeneralError('Correo o contraseña incorrectos.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || busy) return;
    setGeneralError(null);
    setInfoMessage(null);
    const email = resetEmail.trim();
    if (!EMAIL_REGEX.test(email)) {
      setGeneralError('El correo no es válido.');
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setBusyAction('forgot');
    try {
      await sendPasswordResetEmail(auth, email);
      setInfoMessage(
        'Si el correo está registrado, enviamos un enlace para restablecer tu contraseña.',
      );
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/too-many-requests') {
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else if (code === 'auth/invalid-email') {
        setGeneralError('El correo no es válido.');
      } else {
        setInfoMessage(
          'Si el correo está registrado, enviamos un enlace para restablecer tu contraseña.',
        );
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleCheckVerified = async () => {
    if (submittingRef.current || busy || !auth.currentUser) return;
    setGeneralError(null);
    submittingRef.current = true;
    setBusy(true);
    setBusyAction('verify');
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await onVerificationConfirmed();
      } else {
        setGeneralError(
          'Tu correo aún aparece sin verificar. Abre el enlace que enviamos a tu bandeja y vuelve a pulsar este botón.',
        );
      }
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else {
        setGeneralError('No se pudo verificar el estado de la cuenta.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleResendVerification = async () => {
    if (submittingRef.current || busy || !auth.currentUser) return;
    setGeneralError(null);
    submittingRef.current = true;
    setBusy(true);
    setBusyAction('resend');
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMessage(
        `Enlace reenviado a ${auth.currentUser.email ?? 'tu correo'}.`,
      );
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (code === 'auth/network-request-failed') {
        setGeneralError('Revisa tu conexión a internet.');
      } else if (code === 'auth/too-many-requests') {
        setGeneralError(
          'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
        );
      } else {
        setGeneralError('No se pudo reenviar el correo de verificación.');
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  };

  const handleCancelVerify = async () => {
    await signOut(auth);
    setSubView('main');
    setGeneralError(null);
    setInfoMessage(null);
  };

  const renderBrandHeader = () => (
    <div className="mb-5 flex flex-col items-center text-center">
      <svg
        viewBox="0 0 360 64"
        className="mb-2 h-11 w-auto"
        aria-label="ApexRange 3D"
      >
        <g fill="none" fillRule="evenodd">
          <circle cx="24" cy="32" r="18" stroke="#ef4444" strokeWidth="2.8" />
          <line x1="24" y1="8" x2="24" y2="19" stroke="#ef4444" strokeWidth="2.8" />
          <line x1="24" y1="45" x2="24" y2="56" stroke="#ef4444" strokeWidth="2.8" />
          <line x1="0" y1="32" x2="11" y2="32" stroke="#ef4444" strokeWidth="2.8" />
          <line x1="37" y1="32" x2="48" y2="32" stroke="#ef4444" strokeWidth="2.8" />
          <circle cx="24" cy="32" r="3.5" fill="#f97316" />
          <text
            x="60"
            y="38"
            fill="#0f172a"
            fontFamily="Inter, system-ui, sans-serif"
            fontSize="30"
            fontWeight="900"
            letterSpacing="-0.8"
          >
            APEXRANGE
          </text>
          <text
            x="248"
            y="38"
            fill="#f97316"
            fontFamily="Inter, system-ui, sans-serif"
            fontSize="30"
            fontWeight="900"
          >
            3D
          </text>
          <text
            x="61"
            y="55"
            fill="#475569"
            fontFamily="Inter, system-ui, sans-serif"
            fontSize="10.5"
            fontWeight="700"
            letterSpacing="2.4"
          >
            ENTRENADOR DE PUNTERÍA
          </text>
        </g>
      </svg>
      <p className="text-xs font-semibold text-slate-600">
        Guarda tus récords, precisión y progreso de niveles en tu cuenta
      </p>
    </div>
  );

  const renderGoogleDividerAndButton = () => (
    <>
      <div className="my-4 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-bold text-slate-500">o</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={handleGoogleSignIn}
        className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busyAction === 'google' ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
            Conectando con Google...
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.66 2.84C5.82 6.86 8.66 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M4.95 14.55A7.01 7.01 0 0 1 4.58 12c0-.89.16-1.74.37-2.55L1.29 6.61A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.66-2.84z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.34 0-6.18-2.26-7.05-5.32l-3.66 2.84C3.26 21.31 7.31 24 12 24z"
              />
            </svg>
            Continuar con Google
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto p-4">
      <div
        className="w-full max-w-md rounded-xl border border-slate-300/95 p-6 text-slate-900 shadow-2xl"
        style={{ backgroundColor: 'rgba(248, 250, 252, 0.97)' }}
      >
        {renderBrandHeader()}

        {generalError && (
          <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{generalError}</span>
          </div>
        )}

        {infoMessage && (
          <div className="mb-4 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* VIEW: EMAIL VERIFICATION PENDING */}
        {subView === 'verify' && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-orange-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Verifica tu correo electrónico
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Enviamos un enlace de confirmación a{' '}
                <strong className="text-slate-900">
                  {pendingVerificationUser?.email ?? regEmail}
                </strong>
                . Abre el enlace en tu correo para activar tu cuenta.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleCheckVerified}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyAction === 'verify' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verificando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Ya confirmé mi correo
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleResendVerification}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${busyAction === 'resend' ? 'animate-spin' : ''}`}
                />
                {busyAction === 'resend'
                  ? 'Reenviando...'
                  : 'Reenviar enlace de confirmación'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleCancelVerify}
                className="mt-1 cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Usar otro correo / Volver
              </button>
            </div>
          </div>
        )}

        {/* VIEW: FORGOT PASSWORD */}
        {subView === 'forgot' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Restablecer contraseña
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Ingresa tu correo y te enviaremos un enlace para crear una nueva
                contraseña.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full rounded-md border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyAction === 'forgot' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando enlace...
                  </>
                ) : (
                  'Enviar enlace de recuperación'
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubView('main');
                  setGeneralError(null);
                  setInfoMessage(null);
                }}
                className="cursor-pointer py-1 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                Volver a Iniciar sesión
              </button>
            </div>
          </form>
        )}

        {/* VIEW: LINK EXISTING ACCOUNT TO GOOGLE */}
        {subView === 'link_google' && (
          <form onSubmit={handleLinkGoogleSubmit} className="space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Vincular cuenta con Google
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Confirma la contraseña de <strong>{linkEmail}</strong> para unir
                Google y tu cuenta actual sin perder récords.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Contraseña actual
              </label>
              <div className="relative">
                <KeyRound className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={linkPassword}
                  onChange={(e) => setLinkPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyAction === 'link' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Vinculando cuenta...
                  </>
                ) : (
                  'Vincular y entrar'
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingGoogleCred(null);
                  setSubView('main');
                  setGeneralError(null);
                  setInfoMessage(null);
                }}
                className="cursor-pointer py-1 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* MAIN VIEW: LOGIN / REGISTER TABS */}
        {subView === 'main' && (
          <>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-200/80 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setGeneralError(null);
                  setInfoMessage(null);
                }}
                className={`cursor-pointer rounded-md py-2 text-xs font-extrabold transition-colors ${
                  tab === 'login'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setGeneralError(null);
                  setInfoMessage(null);
                }}
                className={`cursor-pointer rounded-md py-2 text-xs font-extrabold transition-colors ${
                  tab === 'register'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="jugador@correo.com"
                      className="w-full rounded-md border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-md border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-500 hover:text-slate-800"
                      aria-label="Mostrar u ocultar contraseña"
                    >
                      {showLoginPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(e) => setKeepSignedIn(e.target.checked)}
                      className="h-4 w-4 rounded accent-orange-600"
                    />
                    Mantener sesión iniciada
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(loginEmail);
                      setSubView('forgot');
                      setGeneralError(null);
                      setInfoMessage(null);
                    }}
                    className="cursor-pointer font-bold text-orange-600 hover:text-orange-500"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy || lockoutSeconds > 0}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-orange-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busyAction === 'login' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Iniciando sesión...
                    </>
                  ) : lockoutSeconds > 0 ? (
                    `Bloqueado (${lockoutSeconds}s)`
                  ) : (
                    'Iniciar sesión'
                  )}
                </button>

                {renderGoogleDividerAndButton()}
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Nombre de usuario (nickname)
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      maxLength={32}
                      value={regNickname}
                      onChange={(e) => setRegNickname(e.target.value)}
                      placeholder="Ej. StrikerPro"
                      className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                  {regErrors.nickname && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {regErrors.nickname}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="jugador@correo.com"
                      className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                  </div>
                  {regErrors.email && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {regErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Contraseña (mínimo 8 caracteres)
                  </label>
                  <div className="relative">
                    <Lock className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showRegPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPass((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-500 hover:text-slate-800"
                      aria-label="Mostrar u ocultar contraseña"
                    >
                      {showRegPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {regErrors.password && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {regErrors.password}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Confirmar contraseña
                  </label>
                  <div className="relative">
                    <Lock className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showRegConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Repite tu contraseña"
                      className="w-full rounded-md border border-slate-300 bg-white py-2 pr-10 pl-9 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirm((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-500 hover:text-slate-800"
                      aria-label="Mostrar u ocultar confirmación"
                    >
                      {showRegConfirm ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {regErrors.confirm && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {regErrors.confirm}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-orange-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busyAction === 'register' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creando cuenta...
                    </>
                  ) : (
                    'Crear cuenta'
                  )}
                </button>

                {renderGoogleDividerAndButton()}
              </form>
            )}

            <div className="mt-4 border-t border-slate-200 pt-3 text-center">
              <button
                type="button"
                onClick={onContinueAsGuest}
                className="w-full cursor-pointer rounded-md border border-slate-300 bg-slate-100 px-4 py-2 text-xs font-extrabold text-slate-700 transition-colors hover:bg-slate-200"
              >
                Jugar como invitado (sin guardar récords)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
