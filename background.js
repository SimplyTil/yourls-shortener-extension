// Import shared i18n module (reuse the same I18n class used by popup/settings)
import './js/i18n.js';

// Set up context menu items when the extension is installed
chrome.runtime.onInstalled.addListener(async () => {
  try {
    // Initialize shared i18n
    await self.i18n.init();
    
    // Clear existing items to prevent duplicates on update
    await new Promise(resolve => chrome.contextMenus.removeAll(resolve));
    
    // Context menu for links
    chrome.contextMenus.create({
      id: 'shortenLink',
      title: self.i18n.get('contextMenuShortenLink') || 'Shorten Link',
      contexts: ['link']
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('Error creating shortenLink menu:', chrome.runtime.lastError);
      }
    });
    
    // Context menu for selected text
    chrome.contextMenus.create({
      id: 'shortenPage',
      title: self.i18n.get('contextMenuShortenPage') || 'Shorten Page',
      contexts: ['selection']
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('Error creating shortenPage menu:', chrome.runtime.lastError);
      }
    });
  } catch (error) {
    console.error('Failed to set up context menu:', error);
  }
});

// Open the popup; fall back to a small popup window if openPopup() is unavailable or rejected.
// Note: in MV3 chrome.action.openPopup() returns a Promise (Chrome 127+), so a plain try/catch is not enough.
async function openPopupOrFallback() {
  try {
    if (typeof chrome.action.openPopup !== 'function') {
      throw new Error('chrome.action.openPopup is not available');
    }
    await chrome.action.openPopup();
  } catch (e) {
    console.warn('Unable to open popup programmatically, using fallback window:', e);
    try {
      await chrome.windows.create({
        url: chrome.runtime.getURL('popup.html'),
        type: 'popup',
        width: 420,
        height: 620
      });
    } catch (err) {
      console.error('Fallback popup window failed:', err);
    }
  }
}

// Handle context menu item clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let url = '';
  let text = '';

  if (info.menuItemId === 'shortenLink') {
    url = info.linkUrl || '';
    text = info.selectionText || '';
  } else if (info.menuItemId === 'shortenPage') {
    url = info.pageUrl || (tab && tab.url) || '';
    text = info.selectionText || '';
  } else {
    return;
  }

  try {
    // One timestamped entry; the popup consumes and removes it, and ignores stale entries.
    await chrome.storage.local.set({
      contextMenuData: { url, text, ts: Date.now() }
    });
  } catch (error) {
    console.error('Error saving context menu data:', error);
  }

  await openPopupOrFallback();
});

// Listen for language change to update context menu titles
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.language) {
    try {
      // Re-initialize i18n with the new language
      await self.i18n.init();
      
      chrome.contextMenus.update('shortenLink', {
        title: self.i18n.get('contextMenuShortenLink') || 'Shorten Link'
      }, () => {
        if (chrome.runtime.lastError) {
          console.error('Error updating shortenLink menu:', chrome.runtime.lastError);
        }
      });
      
      chrome.contextMenus.update('shortenPage', {
        title: self.i18n.get('contextMenuShortenPage') || 'Shorten Page'
      }, () => {
        if (chrome.runtime.lastError) {
          console.error('Error updating shortenPage menu:', chrome.runtime.lastError);
        }
      });
    } catch (error) {
      console.error('Failed to update context menu after language change:', error);
    }
  }
});

// Parse a JSON response body, tolerating things that servers sometimes put around it:
// a UTF-8 BOM, or PHP warnings/notices printed before or after the JSON object.
function parseJsonLenient(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    // fall through to extracting the outermost {...}
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch (e) {
      // give up
    }
  }
  return null;
}

// Listen for messages from popup/settings to handle API requests
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'makeApiRequest') {
    const REQUEST_TIMEOUT_MS = 25000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    // Make API request from background script to help bypass CORS
    fetch(message.url, {
      method: message.method || 'POST',
      body: message.body,
      headers: message.headers || {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      signal: controller.signal
    })
    .then(async response => {
      // YOURLS reports many API-level problems (e.g. "URL already exists", "keyword taken",
      // invalid signature) with HTTP 4xx *and* a meaningful JSON body. Always try to read the
      // body so the caller can inspect it; only fail if it is not JSON.
      const text = await response.text();
      const data = parseJsonLenient(text);

      if (data !== null && typeof data === 'object') {
        return { success: true, data: data, httpStatus: response.status, ok: response.ok };
      }

      // Not JSON: include a short, tag-free excerpt of what the server sent to make this debuggable
      const excerpt = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
      const status = `${response.status}${response.statusText ? ' ' + response.statusText : ''}`;
      throw new Error(response.ok
        ? `Invalid JSON response from server${excerpt ? ': ' + excerpt : ''}`
        : `HTTP error ${status}${excerpt ? ': ' + excerpt : ''}`);
    })
    .then(result => {
      sendResponse(result);
    })
    .catch(error => {
      console.error('API request error:', error);
      const timedOut = error && error.name === 'AbortError';
      sendResponse({
        success: false,
        error: timedOut ? 'API request timed out' : (error.message || 'Unknown error occurred')
      });
    })
    .finally(() => clearTimeout(timeoutId));

    // Return true to indicate we will send a response asynchronously
    return true;
  }
});
