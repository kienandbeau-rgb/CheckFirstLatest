(() => {
  if (window.__checkfirstContentInit) return;
  window.__checkfirstContentInit = true;

  const ext = window.__checkfirstExtractor;
  if (!ext) return;

  let cachedCheckfirstUrl = '';
  chrome.storage.local.get(['checkfirstUrl'], (res) => {
    cachedCheckfirstUrl = (res && res.checkfirstUrl ? res.checkfirstUrl : '').trim();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.checkfirstUrl) {
      cachedCheckfirstUrl = (changes.checkfirstUrl.newValue || '').trim();
    }
  });

  function showUrlSetupBox() {
    const existing = document.getElementById('checkfirst-url-popover');
    if (existing) { existing.remove(); return; }
    const box = document.createElement('div');
    box.id = 'checkfirst-url-popover';
    Object.assign(box.style, {
      position: 'fixed',
      bottom: '72px',
      right: '20px',
      zIndex: '1000000',
      width: '290px',
      background: '#ffffff',
      color: '#0f172a',
      border: '1px solid #cbd5e1',
      borderRadius: '10px',
      padding: '12px',
      boxShadow: '0 8px 28px rgba(15,23,42,0.22)',
      font: '13px/1.4 system-ui, -apple-system, sans-serif'
    });
    const title = document.createElement('div');
    title.textContent = 'Set your CheckFirst URL once';
    Object.assign(title.style, { fontWeight: '700', marginBottom: '6px', color: '#142d4c' });

    const input = document.createElement('input');
    input.type = 'url';
    input.placeholder = 'https://your-site/ or file:///.../index.html';
    Object.assign(input.style, {
      width: '100%', boxSizing: 'border-box', padding: '7px 9px',
      border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12.5px', marginBottom: '8px'
    });

    const row = document.createElement('div');
    Object.assign(row.style, { display: 'flex', gap: '6px', justifyContent: 'flex-end' });

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    Object.assign(cancel.style, { padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontSize: '12px' });
    cancel.addEventListener('click', () => box.remove());

    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Save & Check';
    Object.assign(save.style, { padding: '6px 11px', borderRadius: '6px', border: '0', background: '#142d4c', color: '#fff', fontWeight: '600', cursor: 'pointer', fontSize: '12px' });

    const err = document.createElement('div');
    Object.assign(err.style, { color: '#991b1b', fontSize: '11.5px', marginTop: '6px', display: 'none' });

    save.addEventListener('click', () => {
      const val = input.value.trim();
      if (!ext.isValidCheckFirstUrl(val)) {
        err.textContent = 'Enter a valid http(s):// or file:/// URL.';
        err.style.display = 'block';
        return;
      }
      cachedCheckfirstUrl = val;
      chrome.storage.local.set({ checkfirstUrl: val }, () => {
        box.remove();
        openInCheckFirst(val);
      });
    });

    row.append(cancel, save);
    box.append(title, input, row, err);
    document.body.appendChild(box);
    input.focus();
  }

  function openTargetTab(targetUrl) {
    const a = document.createElement('a');
    a.href = targetUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function openInCheckFirst(explicitUrl) {
    const baseUrl = (explicitUrl || cachedCheckfirstUrl || '').trim();
    if (!ext.isValidCheckFirstUrl(baseUrl)) {
      chrome.storage.local.get(['checkfirstUrl'], (res) => {
        const stored = (res && res.checkfirstUrl ? res.checkfirstUrl : '').trim();
        if (ext.isValidCheckFirstUrl(stored)) {
          cachedCheckfirstUrl = stored;
          openInCheckFirst(stored);
        } else {
          showUrlSetupBox();
        }
      });
      return;
    }

    const cleanBase = baseUrl.split('#')[0];
    const job = ext.grabCleanJob();
    const hash = await ext.encodeJobHash(job);
    openTargetTab(`${cleanBase}${hash}`);
  }

  function ensureFloatBtn() {
    let btn = document.getElementById('checkfirst-float-btn');
    const visible = ext.isJobDetailPage();
    if (!visible) {
      if (btn) btn.style.display = 'none';
      return;
    }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'checkfirst-float-btn';
      btn.type = 'button';
      btn.textContent = 'Check with CheckFirst \u2192';
      Object.assign(btn.style, {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: '999999',
        background: '#142d4c',
        color: '#ffffff',
        border: '2px solid #ffffff',
        borderRadius: '999px',
        padding: '10px 16px',
        font: '600 13.5px system-ui, -apple-system, sans-serif',
        cursor: 'pointer',
        boxShadow: '0 4px 16px rgba(15,23,42,0.28)'
      });
      btn.addEventListener('click', () => openInCheckFirst());
      document.body.appendChild(btn);
    }
    btn.style.display = 'inline-block';
  }

  ensureFloatBtn();
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl || !document.getElementById('checkfirst-float-btn')) {
      lastUrl = location.href;
      ensureFloatBtn();
    } else if (location.hostname.includes('indeed.com')) {
      ensureFloatBtn();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.action === 'GRAB_JOB') sendResponse(ext.grabCleanJob());
  });
})();
