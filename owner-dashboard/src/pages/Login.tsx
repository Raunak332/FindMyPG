import { useState, type FormEvent } from 'react';
import { BarChart2, Clock, Shield } from 'react-feather';
import { ApiError, errorMessage } from '../api/client';
import { authApi } from '../api/endpoints';
import { BrandMark } from '../components/AppShell';
import { Turnstile, TURNSTILE_SITE_KEY } from '../components/Turnstile';
import { Button, Field, TextInput } from '../components/ui';
import { useSession } from '../session';

type Mode = 'owner' | 'admin';

export function LoginPage() {
  const { signIn } = useSession();
  const [mode, setMode] = useState<Mode>('owner');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaReady = !TURNSTILE_SITE_KEY || !!captchaToken;

  const validPhone = /^[6-9]\d{9}$/.test(phone);

  async function sendOtp(e?: FormEvent) {
    e?.preventDefault();
    if (!validPhone) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }
    if (!captchaReady) {
      setError('Please complete the security check below');
      return;
    }
    const token = captchaToken ?? undefined;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'owner') await authApi.sendOwnerOtp(phone, token);
      else await authApi.sendAdminOtp(phone, token);
      setStep('otp');
      setOtp('');
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'OWNER_NOT_REGISTERED'
          ? 'This number does not have owner access yet. Contact FindMyPG to get access.'
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
      // Turnstile tokens are single-use: get a fresh one for "Resend code".
      if (TURNSTILE_SITE_KEY) setCaptchaReset((n) => n + 1);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'owner') {
        signIn(await authApi.verifyOwnerOtp(phone, otp));
      } else {
        const { role, session } = await authApi.verifyAdminOtp(phone, otp);
        if (role !== 'ADMIN') {
          setError('This number is not an admin.');
          return;
        }
        signIn(session);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setStep('phone');
    setError(null);
  }

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="brand" style={{ padding: 0 }}>
          <BrandMark />
          <div>
            FindMyPG
            <small>For owners</small>
          </div>
        </div>
        <div>
          <h1>Keep your PG listing accurate in a minute a day.</h1>
          <div className="points">
            <div className="point">
              <span><BarChart2 size={16} /></span> Update rent, deposit and free rooms instantly
            </div>
            <div className="point">
              <span><Clock size={16} /></span> Pause your listing when you're full
            </div>
            <div className="point">
              <span><Shield size={16} /></span> Name, address and photo changes are reviewed before going live
            </div>
          </div>
        </div>
        <p className="small" style={{ color: 'rgba(255,255,255,0.5)' }}>Access is by invitation from FindMyPG.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="segmented" role="tablist">
            <button className={mode === 'owner' ? 'on' : ''} onClick={() => switchMode('owner')} role="tab" aria-selected={mode === 'owner'}>
              PG owner
            </button>
            <button className={mode === 'admin' ? 'on' : ''} onClick={() => switchMode('admin')} role="tab" aria-selected={mode === 'admin'}>
              Admin
            </button>
          </div>

          {step === 'phone' ? (
            <form className="stack" onSubmit={sendOtp}>
              <div className="stack tight">
                <h2>{mode === 'owner' ? 'Sign in to your dashboard' : 'Admin sign in'}</h2>
                <p className="muted">We'll send a 6-digit code to your registered number on WhatsApp.</p>
              </div>
              <Field label="Mobile number" error={error}>
                <TextInput
                  prefix="+91"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  placeholder="98765 43210"
                  value={phone}
                  invalid={!!error}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                />
              </Field>
              <Button type="submit" size="lg" block loading={busy} disabled={!validPhone || !captchaReady}>
                Send code
              </Button>
            </form>
          ) : (
            <form className="stack" onSubmit={verify}>
              <div className="stack tight">
                <h2>Enter the code</h2>
                <p className="muted">
                  Sent to +91 {phone}.{' '}
                  <a href="#" onClick={(e) => { e.preventDefault(); setStep('phone'); }}>Change</a>
                </p>
              </div>
              <Field error={error}>
                <TextInput
                  className="otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="••••••"
                  value={otp}
                  invalid={!!error}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                />
              </Field>
              <Button type="submit" size="lg" block loading={busy} disabled={otp.length !== 6}>
                Verify and sign in
              </Button>
              <Button variant="ghost" onClick={() => void sendOtp()} disabled={busy || !captchaReady}>
                Resend code
              </Button>
            </form>
          )}
          <Turnstile onToken={setCaptchaToken} resetKey={captchaReset} />
        </div>
      </section>
    </div>
  );
}
