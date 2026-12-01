// 회피의 달인 PC 앱
// 인터넷이 되면 항상 깃허브에 올라간 최신 게임을 열고, 안 되면 앱 안에 들어 있는 게임을 연다.
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');

const LIVE_URL = 'https://exnoc7.github.io/evasion/';
const LOCAL_FILE = path.join(__dirname, 'app', 'index.html');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 800,
    minHeight: 450,
    title: '회피의 달인',
    backgroundColor: '#d9c497',
    icon: path.join(__dirname, 'app', 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true }
  });

  let fellBack = false;
  const fallback = () => { if (!fellBack) { fellBack = true; win.loadFile(LOCAL_FILE); } };
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && !String(url).startsWith('file:')) fallback(); });
  win.loadURL(LIVE_URL).catch(fallback);

  // 게임 안의 바깥 링크는 기본 브라우저로 연다
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });

  // F11: 전체화면 켜기/끄기
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

// 구글 로그인은 'Electron'이라고 적힌 브라우저를 막는다 → 보통 크롬처럼 보이게 이름표에서 뺀다
app.userAgentFallback = app.userAgentFallback.replace(/\s?(Electron|[\w-]*evasion[\w-]*)\/\S+/gi, '');

// 윈도우에서는 메뉴 막대를 없애고, 맥에서는 기본 메뉴(종료 단축키 등)를 남긴다
if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => app.quit());
