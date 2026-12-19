/**
 * Utility functions for YOURLS Shortener Extension
 */

// URL validation and formatting
const url = {
  // Validate URL format
  isValid: (str) => {
    try {
      new URL(str);
      return true;
    } catch (e) {
      return false;
    }
  },
  
  // Ensure URL has trailing slash
  ensureTrailingSlash: (str) => {
    // This returns empty string for falsy values which could cause issues
    // Should validate input is a string first
    if (typeof str !== 'string') {
      return '';
    }
    if (!str.trim()) return '';
    return str.endsWith('/') ? str : `${str}/`;
  },
  
  // Get domain from URL
  getDomain: (str) => {
    try {
      const url = new URL(str);
      return url.hostname;
    } catch (e) {
      return null;
    }
  },
  
  // Build API URL
  buildApiUrl: (baseUrl) => {
    // Missing validation that baseUrl is a valid URL
    if (!baseUrl || !url.isValid(baseUrl)) {
      throw new Error('Invalid base URL provided');
    }
    const sanitizedUrl = url.ensureTrailingSlash(baseUrl);
    return `${sanitizedUrl}yourls-api.php`;
  }
};

// Clipboard functions with Clipboard API fallback
const clipboard = {
  // Copy text to clipboard - returns a Promise
  copy: (text) => {
    // Validate text input
    if (typeof text !== 'string') {
      return Promise.reject(new Error('Text must be a string'));
    }
    
    // Use Clipboard API if available
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    } 
    
    // Fallback to execCommand
    return new Promise((resolve, reject) => {
      const success = clipboard.fallbackCopy(text);
      if (success) {
        resolve();
      } else {
        reject(new Error('Fallback copy failed'));
      }
    });
  },
  
  // Fallback copy method using execCommand
  fallbackCopy: (text) => {
    if (typeof document === 'undefined') {
      return false;
    }
    
    const textArea = document.createElement('textarea');
    textArea.value = text;
    
    // Style the textarea to be invisible
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    textArea.style.left = '-9999px';
    
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    let successful = false;
    try {
      successful = document.execCommand('copy');
    } catch (err) {
      console.error('Fallback copy failed:', err);
    }
    
    document.body.removeChild(textArea);
    return successful;
  },
  
  // Copy with button feedback - handles the full copy UX flow
  copyWithFeedback: (text, button, successText, defaultText, duration = 2000) => {
    if (!text || !button) return Promise.reject(new Error('Text and button required'));
    
    return clipboard.copy(text)
      .then(() => {
        button.textContent = successText;
        button.classList.add('copied');
        setTimeout(() => {
          button.textContent = defaultText;
          button.classList.remove('copied');
        }, duration);
        return true;
      })
      .catch(err => {
        console.error('Copy failed:', err);
        return false;
      });
  }
};

// DOM helper functions
const dom = {
  // Safely get DOM element with error handling
  getElement: (id) => {
    const element = document.getElementById(id);
    if (!element) {
      console.warn(`Element not found: ${id}`);
    }
    return element;
  },
  
  // Create an element with attributes and content
  createElement: (tag, attributes = {}, textContent = '') => {
    const element = document.createElement(tag);
    
    // Set attributes
    Object.keys(attributes).forEach(key => {
      if (key === 'className') {
        element.className = attributes[key];
      } else {
        element.setAttribute(key, attributes[key]);
      }
    });
    
    // Set text content if provided
    if (textContent) {
      element.textContent = textContent;
    }
    
    return element;
  },
  
  // Sanitize text to prevent XSS
  sanitize: (text) => {
    if (text === undefined || text === null || text === '') return '';
    
    return String(text).replace(/[<>&"']/g, c => {
      return {
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }
};

// API request helper 
const api = {
  // Make API request via background script.
  // Resolves with the parsed JSON body of the response - even for HTTP 4xx answers,
  // because YOURLS puts useful information (status/code/message/shorturl) into those bodies.
  // Rejects only if the server could not be reached or did not return JSON.
  request: (apiUrl, params, method = 'POST') => {
    if (!apiUrl) {
      return Promise.reject(new Error('API URL is required'));
    }
    
    const body = new URLSearchParams(params).toString();
    
    return new Promise((resolve, reject) => {
      try {
        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
          throw new Error('Chrome runtime not available');
        }
        
        const timeoutId = setTimeout(() => {
          reject(new Error('API request timed out'));
        }, 30000); // 30-second timeout
        
        chrome.runtime.sendMessage({
          action: 'makeApiRequest',
          url: apiUrl,
          method: method,
          body: body,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
          }
        }, response => {
          clearTimeout(timeoutId);
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else if (response && response.success) {
            resolve(response.data);
          } else {
            reject(new Error(response?.error || 'API request failed'));
          }
        });
      } catch (error) {
        reject(error);
      }
    });
  },
  
  // Extract the short URL from a YOURLS "shorturl" response.
  // Returns { shortUrl, alreadyExisted } or null if there is no usable short URL.
  // YOURLS answers with status "fail" / code "error:url" (HTTP 400) when the long URL was
  // already shortened before, but still includes the existing short URL in the body.
  getShortUrl: (data) => {
    if (!data || typeof data !== 'object' || typeof data.shorturl !== 'string' || !data.shorturl) {
      return null;
    }
    if (data.status === 'success') {
      return { shortUrl: data.shorturl, alreadyExisted: false };
    }
    if (data.code === 'error:url') {
      return { shortUrl: data.shorturl, alreadyExisted: true };
    }
    return null;
  },
  
  // Turn a failed YOURLS API response into a localized, plain-text message.
  // i18n is passed in because this file loads before the i18n module.
  describeError: (data, i18nInstance) => {
    const raw = data && typeof data.message === 'string' ? data.message : '';
    const code = data && typeof data.code === 'string' ? data.code : '';
    
    if (code === 'error:keyword' || raw.includes('Keyword already exists')) {
      return i18nInstance.get('apiErrorKeywordExists');
    }
    if (code === 'error:url' || raw.includes('already exists')) {
      return i18nInstance.get('apiErrorUrlExists');
    }
    if (raw.includes('Missing or malformed URL')) {
      return i18nInstance.get('apiErrorMissingUrl');
    }
    if (raw) {
      return i18nInstance.get('apiErrorUnknown', { message: raw });
    }
    return i18nInstance.get('errorNetwork');
  }
};

// Export utilities - needs check for window availability
if (typeof window !== 'undefined') {
  window.utils = {
    url,
    clipboard,
    dom,
    api
  };
} else {
  // For background contexts or service workers
  self.utils = {
    url,
    api
  };
}
