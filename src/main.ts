import './styles.css';
import { App } from './app';
import { loadSetting } from './core/persist';
import { detectLanguage, LANGUAGE_SETTING_KEY, setLanguage } from './i18n';
import { loadConfigOverrides } from './debug/debugPanel';
import { registerOfflineApp } from './ui/updateNotice';

// UI language: ?lang=… in the URL, else the remembered choice, else the browser language, else English.
setLanguage(
  detectLanguage({
    urlParam: new URLSearchParams(location.search).get('lang'),
    saved: loadSetting(LANGUAGE_SETTING_KEY),
    browser: navigator.languages,
  }),
);

// Apply values tuned in the debug panel before anything reads the config.
loadConfigOverrides();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

void new App({
  canvas: $<HTMLCanvasElement>('scene'),
  video: $<HTMLVideoElement>('webcam'),
  hud: $('hud'),
  overlay: $('overlay'),
  debug: $('debug-host'),
}).start();

// Service worker: offline play and "new version" hint (no-op in dev and in the single-file build).
registerOfflineApp();
