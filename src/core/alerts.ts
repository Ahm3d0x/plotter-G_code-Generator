/**
 * Zero-dependency offline alert helpers (Web Audio chime, vibration, Browser Notifications)
 * for reminding the user to inspect/sharpen a pencil tip during long Centauri Carbon plots,
 * since the printer itself has no onboard buzzer (M300 is ignored).
 */

export type BrowserNotifPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotifPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotifPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || 'denied';
  }
}

export function playTipCheckChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const notes = [880, 1108.73, 1318.51]; // A5 -> C#6 -> E6 bright chime
    const start = ctx.currentTime + 0.02;

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + i * 0.16);
      gain.gain.setValueAtTime(0.001, start + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.22, start + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + i * 0.16 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + i * 0.16);
      osc.stop(start + i * 0.16 + 0.45);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Browser autoplay policy may block audio before first user gesture
  }
}

export function triggerTipAlertVibration(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([250, 120, 250, 120, 350]);
    } catch {
      // Ignore vibration errors
    }
  }
}

export function showTipCheckNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'plotter-tip-check',
    });
  } catch {
    // Some mobile contexts restrict direct Notification constructor
  }
}

export function fireTipCheckAlert(title: string, body: string): void {
  playTipCheckChime();
  triggerTipAlertVibration();
  showTipCheckNotification(title, body);
}

export function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
