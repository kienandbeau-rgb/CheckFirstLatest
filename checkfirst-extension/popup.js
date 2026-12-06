const urlInput = document.getElementById('url');
const msg = document.getElementById('msg');

function setStatus(text, isError = false) {
  msg.textContent = text;
  msg.className = isError ? 'err' : '';
}

function isValidUrl(v) {
  return window.__checkfirstExtractor
    ? window.__checkfirstExtractor.isValidCheckFirstUrl(v)
    : /^(?:https?:\/\/|file:\/\/\/)/i.test(String(v || '').trim());
}

chrome.storage.local.get(['checkfirstUrl'], (res) => {
  if (res.checkfirstUrl) urlInput.value = res.checkfirstUrl;
});

document.getElementById('saveBtn').addEventListener('click', () => {
  const v = urlInput.value.trim();
  if (!isValidUrl(v)) { setStatus('Enter a valid http(s):// or file:/// CheckFirst URL.', true); return; }
  chrome.storage.local.set({ checkfirstUrl: v }, () => { setStatus('URL saved.'); });
});

document.getElementById('useTabBtn').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const raw = (tab && tab.url ? tab.url : '').split('#')[0].split('?')[0];
    if (!isValidUrl(raw)) {
      setStatus('Open CheckFirst in a tab first, or paste its URL above.', true);
      return;
    }
    urlInput.value = raw;
    chrome.storage.local.set({ checkfirstUrl: raw }, () => { setStatus('Current tab URL saved as CheckFirst.'); });
  } catch {
    setStatus('Could not read the active tab URL.', true);
  }
});

document.getElementById('grabBtn').addEventListener('click', async () => {
  const baseUrl = urlInput.value.trim();
  if (!isValidUrl(baseUrl)) { setStatus('Save a valid CheckFirst URL above first.', true); return; }
  chrome.storage.local.set({ checkfirstUrl: baseUrl });

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) { setStatus('No active browser tab found.', true); return; }
    if (tab.url && /^(?:chrome|edge|about|chrome-extension):/i.test(tab.url)) {
      setStatus('Cannot read browser internal pages. Open a job advert tab first.', true);
      return;
    }

    let job = null;
    try {
      job = await chrome.tabs.sendMessage(tab.id, { action: 'GRAB_JOB' });
    } catch {}

    if (!job || !job.text) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extractor.js'] });
      const res = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => (window.__checkfirstExtractor ? window.__checkfirstExtractor.grabCleanJob() : null)
      });
      job = res && res[0] ? res[0].result : null;
    }

    if (!job || !job.text || job.text.length < 40) {
      setStatus('Could not find advert text on this page. Copy the advert and use Paste & Check in CheckFirst.', true);
      return;
    }

    const hash = await window.__checkfirstExtractor.encodeJobHash(job);
    const target = `${baseUrl.split('#')[0]}${hash}`;
    chrome.tabs.create({ url: target });
    setStatus('Opened in CheckFirst.');
  } catch {
    setStatus('This page restricts extensions (e.g. a browser PDF viewer). Copy the text and use Paste & Check instead.', true);
  }
});
