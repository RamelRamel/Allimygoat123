import { useCallback, useEffect, useState } from 'react';
import { RotateCw, ShieldCheck } from 'lucide-react';

interface CaptchaFieldProps {
  value: string;
  onChange: (value: string) => void;
  onChallengeChange: (captchaId: string) => void;
  refreshSignal: number;
  disabled?: boolean;
}

export function CaptchaField({
  value,
  onChange,
  onChallengeChange,
  refreshSignal,
  disabled = false,
}: CaptchaFieldProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCaptcha = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/auth/captcha', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.captchaId || !data.imageUrl) {
        throw new Error(data.error || 'Unable to load security code.');
      }
      setImageUrl(data.imageUrl);
      onChallengeChange(data.captchaId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load CAPTCHA.');
    } finally {
      setLoading(false);
    }
  }, [onChallengeChange]);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha, refreshSignal]);

  return (
    <div className="p-3 bg-slate-50 border border-slate-300 rounded-md space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0B1F3A]" />
          Security Verification (CAPTCHA)
        </span>
        <button
          type="button"
          disabled={loading || disabled}
          onClick={() => {
            onChange('');
            void loadCaptcha();
          }}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B1F3A] hover:underline whitespace-nowrap disabled:opacity-50"
        >
          <RotateCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          New Code
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="shrink-0 border border-slate-300 bg-white rounded overflow-hidden w-[220px] h-[64px] flex items-center justify-center">
          {loadError ? (
            <span className="text-[11px] text-rose-700 px-2 text-center">{loadError}</span>
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt="Distorted 6-character CAPTCHA security code"
              width={220}
              height={64}
              className="w-[220px] h-[64px] object-contain select-none"
            />
          ) : (
            <span className="text-[11px] text-slate-400">Loading challenge...</span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <label className="sr-only" htmlFor="kyr-captcha-input">
            Enter the 6 characters shown in the CAPTCHA image
          </label>
          <input
            id="kyr-captcha-input"
            type="text"
            required
            maxLength={6}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="ENTER 6 CHARS"
            className="w-full px-3 py-2.5 text-sm font-mono uppercase tracking-widest bg-white border border-slate-300 rounded-md"
          />
          <p className="text-[11px] text-slate-500 mt-1">Case-insensitive · Single-use code</p>
        </div>
      </div>
    </div>
  );
}
