/*
 * ⊹ CLOVER OOC ⊹
 * Wand-menu button that opens the CLOVER OOC site in a fullscreen in-app frame.
 * The frame is created on first open and destroyed on close; nothing is
 * fetched, prefetched or preconnected while the overlay is closed.
 */

const TAG = 'COC';
const SITE_URL = 'https://aceeenvw.github.io/clover-ooc/';
const LOAD_TIMEOUT_MS = 15000;
const TAP_DEBOUNCE_MS = 400;
const MOUNT_RETRIES = 10;
const MOUNT_RETRY_MS = 300;

const VERSION = '1.0.2';
const BUILD_ID = btoa(
    [0x02, 0x02, 0x00, 0x09, 0x08, 0x01]
        .reduce((acc, d) => acc.concat(acc[acc.length - 1] + d), [0x61])
        .map(c => String.fromCharCode(c))
        .join('') + `:${VERSION}`,
);

function warn(step, err) {
    console.warn(`[${TAG}] ${step}`, err);
}

// ===== I18N =====

const I18N = {
    en: {
        label: 'CLOVER OOC',
        wandTitle: 'Open CLOVER OOC',
        loading: 'Loading…',
        failed: 'CLOVER OOC could not be loaded.',
        retry: 'Retry',
        home: 'Back to start',
        close: 'Close',
    },
    ru: {
        label: 'CLOVER OOC',
        wandTitle: 'Открыть CLOVER OOC',
        loading: 'Загрузка…',
        failed: 'Не удалось загрузить CLOVER OOC.',
        retry: 'Повторить',
        home: 'Вернуться в начало',
        close: 'Закрыть',
    },
};

function t(key) {
    let locale = 'en';
    try {
        locale = SillyTavern.getContext().getCurrentLocale?.() || 'en';
    } catch (_) { /* locale lookup is optional */ }
    const dict = locale.startsWith('ru') ? I18N.ru : I18N.en;
    return dict[key] || I18N.en[key] || key;
}

// ===== STATE =====

const els = {};
const teardown = [];
let open = false;
let loadTimer = null;
let mountTimer = null;
let historyPushed = false;
let lastFocus = null;

function on(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    teardown.push(() => target.removeEventListener(type, handler, options));
}

// ===== WAND BUTTON =====

function addWandButton() {
    const menu = document.getElementById('extensionsMenu');
    if (!(menu instanceof HTMLElement)) return false;
    if (els.wand) return true;

    const btn = document.createElement('div');
    btn.id = 'coc_wand_button';
    btn.className = 'list-group-item flex-container flexGap5 interactable';
    btn.tabIndex = 0;
    btn.setAttribute('role', 'button');
    btn.title = t('wandTitle');

    const icon = document.createElement('div');
    icon.className = 'fa-solid fa-clover extensionsMenuExtensionButton';
    const text = document.createElement('span');
    text.textContent = t('label');
    btn.append(icon, text);

    let lastFire = 0;
    const activate = (e) => {
        // No stopPropagation: SillyTavern closes the wand dropdown on bubble.
        e.preventDefault();
        const now = Date.now();
        if (now - lastFire < TAP_DEBOUNCE_MS) return;
        lastFire = now;
        openOverlay();
    };
    on(btn, 'click', activate);
    on(btn, 'keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') activate(e);
    });

    menu.append(btn);
    els.wand = btn;
    return true;
}

function mountWandButton() {
    if (addWandButton() || mountTimer) return;
    let tries = 0;
    mountTimer = setInterval(() => {
        if (addWandButton() || ++tries >= MOUNT_RETRIES) {
            clearInterval(mountTimer);
            mountTimer = null;
        }
    }, MOUNT_RETRY_MS);
    teardown.push(() => clearInterval(mountTimer));
}

// ===== OVERLAY =====

function makeBarButton(id, iconClass, labelKey) {
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.className = 'coc-bar-btn';
    btn.title = t(labelKey);
    btn.setAttribute('aria-label', t(labelKey));
    const icon = document.createElement('i');
    icon.className = iconClass;
    icon.setAttribute('aria-hidden', 'true');
    btn.append(icon);
    return btn;
}

function buildOverlay() {
    const overlay = document.createElement('div');
    overlay.id = 'coc_overlay';
    overlay.dataset.build = BUILD_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', t('label'));

    const bar = document.createElement('div');
    bar.className = 'coc-bar';

    const close = makeBarButton('coc_close', 'fa-solid fa-xmark', 'close');
    on(close, 'click', () => closeOverlay());

    const home = makeBarButton('coc_home', 'fa-solid fa-rotate-right', 'home');
    on(home, 'click', () => loadFrame());

    bar.append(close, home);

    const stage = document.createElement('div');
    stage.className = 'coc-stage';

    const spinner = document.createElement('div');
    spinner.className = 'coc-spinner';
    spinner.textContent = t('loading');

    const error = document.createElement('div');
    error.className = 'coc-error';
    const errorText = document.createElement('p');
    errorText.textContent = t('failed');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'coc-retry';
    retry.textContent = t('retry');
    on(retry, 'click', () => loadFrame());
    error.append(errorText, retry);

    stage.append(spinner, error);
    overlay.append(stage, bar);
    document.body.append(overlay);

    Object.assign(els, { overlay, stage, close });
}

function setStage(mode) {
    els.overlay.dataset.state = mode;
}

function clearLoadTimer() {
    clearTimeout(loadTimer);
    loadTimer = null;
}

function clearFrame() {
    clearLoadTimer();
    els.frame?.remove();
    els.frame = null;
}

function loadFrame() {
    clearFrame();
    setStage('loading');

    const frame = document.createElement('iframe');
    frame.className = 'coc-frame';
    frame.title = t('label');
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('scrolling', 'yes');
    frame.setAttribute(
        'sandbox',
        'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms',
    );

    const fail = () => {
        clearFrame();
        setStage('error');
    };

    frame.addEventListener('load', () => {
        clearLoadTimer();
        setStage('ready');
    }, { once: true });
    frame.addEventListener('error', fail, { once: true });

    loadTimer = setTimeout(fail, LOAD_TIMEOUT_MS);
    els.frame = frame;
    els.stage.append(frame);
    frame.src = SITE_URL;
}

// ===== OPEN / CLOSE =====

function openOverlay() {
    if (open) return;
    if (!els.overlay) buildOverlay();

    lastFocus = document.activeElement;
    open = true;
    document.documentElement.classList.add('coc-locked');
    document.body.classList.add('coc-locked');
    els.overlay.classList.add('coc-open');
    loadFrame();
    els.close.focus();

    try {
        history.pushState({ cocOverlay: true }, '');
        historyPushed = true;
    } catch (err) {
        warn('history', err);
    }
}

function closeOverlay(fromPopstate = false) {
    if (!open) return;
    open = false;

    clearFrame();
    els.overlay.classList.remove('coc-open');
    els.overlay.removeAttribute('data-state');
    document.documentElement.classList.remove('coc-locked');
    document.body.classList.remove('coc-locked');

    const shouldPop = historyPushed && !fromPopstate;
    historyPushed = false;
    if (shouldPop) {
        try {
            history.back();
        } catch (err) {
            warn('history', err);
        }
    }

    if (lastFocus instanceof HTMLElement && lastFocus.isConnected) lastFocus.focus();
    lastFocus = null;
}

// ===== INIT =====

on(document, 'keydown', (e) => {
    if (open && e.key === 'Escape') {
        e.preventDefault();
        closeOverlay();
    }
});

on(window, 'popstate', () => {
    if (open) closeOverlay(true);
});

mountWandButton();

try {
    const { eventSource, eventTypes } = SillyTavern.getContext();
    eventSource.on(eventTypes.APP_READY, mountWandButton);
    teardown.push(() => eventSource.removeListener(eventTypes.APP_READY, mountWandButton));
} catch (err) {
    warn('init', err);
}

export function disable() {
    closeOverlay();
    while (teardown.length) {
        try {
            teardown.pop()();
        } catch (err) {
            warn('teardown', err);
        }
    }
    els.wand?.remove();
    els.overlay?.remove();
    for (const key of Object.keys(els)) delete els[key];
}
