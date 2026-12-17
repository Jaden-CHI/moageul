// 설치형 웹앱(PWA): 서비스 워커 등록과 '앱 설치' 버튼.
// .hwp/.hwpx 파일 연결은 manifest의 file_handlers와 command/pwa-file-handling.ts(rhwp)가 맡는다.

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function isInstalledApp(win: Pick<Window, 'matchMedia'> = window): boolean {
  return ['standalone', 'window-controls-overlay', 'minimal-ui']
    .some(mode => win.matchMedia(`(display-mode: ${mode})`).matches);
}

export function canUseServiceWorker(protocol: string, hasServiceWorker: boolean, production: boolean): boolean {
  return production && hasServiceWorker && (protocol === 'https:' || protocol === 'http:');
}

export function installPwa(): void {
  const button = document.getElementById('moa-install') as HTMLButtonElement | null;
  if (isInstalledApp()) document.documentElement.dataset.moaInstalled = 'true';

  if (canUseServiceWorker(location.protocol, 'serviceWorker' in navigator, import.meta.env.PROD)) {
    const register = () => navigator.serviceWorker
      .register(new URL('sw.js', document.baseURI), { scope: new URL('./', document.baseURI).pathname })
      .catch(error => console.warn('[pwa] 서비스 워커 등록 실패:', error));
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register(), { once: true });
  }

  if (!button) return;
  let deferred: InstallPromptEvent | null = null;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    button.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    button.hidden = true;
  });
  button.onmousedown = event => event.preventDefault();
  button.onclick = async () => {
    if (!deferred) return;
    const prompt = deferred;
    deferred = null;
    button.hidden = true;
    await prompt.prompt();
    await prompt.userChoice;
  };
}
