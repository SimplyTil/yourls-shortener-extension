document.addEventListener('DOMContentLoaded', async () => {
  // Use shared utilities
  const { clipboard: clipboardUtils, dom: domUtils, api: apiUtils, url: urlUtils } = window.utils;
  
  // Initialize i18n
  try {
    await i18n.init();
  } catch (error) {
    console.error('Failed to initialize i18n:', error);
    // Continue with default English
  }
  
  // Set RTL if needed
  if (i18n.isRtl()) {
    document.documentElement.setAttribute('dir', 'rtl');
  } else {
    document.documentElement.setAttribute('dir', 'ltr');
  }
  
  // Use shared DOM utility for element access
  const getElement = domUtils.getElement;
  
  // Icons come from the SVG sprite in settings.html
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const ICON_COPY = icon('copy');
  const ICON_CHECK = icon('check');
  
  // Keep the document language in sync (screen readers, hyphenation, font selection)
  const applyDocumentLanguage = () => {
    document.documentElement.setAttribute('lang', i18n.getCurrentLanguage().replace('_', '-'));
  };
  applyDocumentLanguage();
  
  // Helper function to get or create dynamic elements
  function getOrCreateElement(id, tagName = 'div', className = '') {
    let element = document.getElementById(id);
    if (!element) {
      element = document.createElement(tagName);
      element.id = id;
      if (className) {
        element.className = className;
      }
    }
    return element;
  }
  
  // Function to apply all translations
  function applyTranslations() {
    // Apply translations to elements with data-i18n attribute
    document.querySelectorAll('[data-i18n]').forEach(element => {
      const key = element.getAttribute('data-i18n');
      element.textContent = i18n.get(key);
    });
    
    // Apply HTML translations to elements with data-i18n-html attribute
    document.querySelectorAll('[data-i18n-html]').forEach(element => {
      const key = element.getAttribute('data-i18n-html');
      element.innerHTML = i18n.get(key);
    });
    
    // Apply translations to elements with data-i18n-placeholder attribute
    document.querySelectorAll('[data-i18n-placeholder]').forEach(element => {
      const key = element.getAttribute('data-i18n-placeholder');
      element.setAttribute('placeholder', i18n.get(key));
    });
  }
  
  // Apply translations immediately on page load
  applyTranslations();
  
  // Tab functionality with performance optimizations
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');
  
  // Store the current active tab for restoring on page refresh
  let currentTab = localStorage.getItem('yourlsActiveTab') || 'servers';
  
  // Function to switch tabs
  function switchTab(targetTab) {
    // Remove active class from all tabs and contents
    tabButtons.forEach(btn => btn.classList.remove('active'));
    tabContents.forEach(content => content.classList.remove('active'));
    
    // Add active class to clicked tab and corresponding content
    const activeButton = document.querySelector(`.tab-button[data-tab="${targetTab}"]`);
    if (activeButton) {
      activeButton.classList.add('active');
      // Update ARIA attributes for accessibility
      activeButton.setAttribute('aria-selected', 'true');
    }
    
    const targetContent = document.getElementById(targetTab);
    if (targetContent) {
      targetContent.classList.add('active');
      
      // Load data based on tab
      if (targetTab === 'dashboard') {
        setTimeout(() => loadDashboardData(), 100);
      } else if (targetTab === 'analytics') {
        setTimeout(() => loadAnalyticsData(), 100);
      } else if (targetTab === 'general') {
        setTimeout(() => loadChangelogData(), 100);  // Add timeout for better reliability
      }
      
      // Save active tab to localStorage
      localStorage.setItem('yourlsActiveTab', targetTab);
    }
  }
  
  // Enhanced tab functionality with smooth transitions
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const targetTab = button.getAttribute('data-tab');
      switchTab(targetTab);
    });
    
    // Set ARIA attributes for accessibility
    button.setAttribute('aria-selected', 'false');
  });
  
  // Activate the saved tab or default to 'servers'
  switchTab(currentTab);
  
  // Function to load changelog data with caching and language support
  let changelogCache = {};
  
  async function loadChangelogData() {
    const changelogContent = getElement('changelog-content');
    if (!changelogContent) {
      console.error('Changelog content element not found');
      return;
    }

    try {
      // Show loading state
      changelogContent.innerHTML = `<div class="loading-state">${i18n.get('loadingChangelog') || 'Loading changelog...'}</div>`;
      
      // Get current language
      const currentLang = i18n.getCurrentLanguage() || 'en';
      
      // Use cached data if available for this language
      if (changelogCache[currentLang]) {
        renderChangelog(changelogCache[currentLang]);
        return;
      }
      
      // Try to load changelog for current language
      let changelogData;
      try {
        const response = await fetch(chrome.runtime.getURL(`data/changelog-${currentLang}.json`));
        if (!response.ok) {
          throw new Error(`Changelog not found for ${currentLang}`);
        }
        changelogData = await response.json();
      } catch (error) {
        console.warn(`Failed to load changelog for ${currentLang}, falling back to English:`, error);
        
        // Fallback to English if the language-specific changelog doesn't exist
        const fallbackResponse = await fetch(chrome.runtime.getURL('data/changelog-en.json'));
        if (!fallbackResponse.ok) {
          throw new Error(`Failed to load fallback English changelog: ${fallbackResponse.status}`);
        }
        changelogData = await fallbackResponse.json();
      }
      
      // Cache the data for this language
      changelogCache[currentLang] = changelogData;
      
      // Render the changelog
      renderChangelog(changelogData);
      
    } catch (error) {
      console.error('Failed to load changelog:', error);
      if (changelogContent) {
        changelogContent.innerHTML = `<div class="loading-state error-state">${i18n.get('changelogLoadError') || 'Failed to load changelog data'}</div>`;
      }
    }
    
    function renderChangelog(data) {
      // Clear existing content
      changelogContent.innerHTML = '';
      
      // Generate changelog HTML
      if (!data.versions || !Array.isArray(data.versions) || data.versions.length === 0) {
        changelogContent.innerHTML = `<div class="loading-state">${i18n.get('noChangelogEntries') || 'No changelog entries found'}</div>`;
        return;
      }
      
      data.versions.forEach(version => {
        const versionEl = document.createElement('div');
        versionEl.className = 'changelog-version';
        
        const headerEl = document.createElement('div');
        headerEl.className = 'version-header';
        
        const versionNumberEl = document.createElement('span');
        versionNumberEl.className = 'version-number';
        versionNumberEl.textContent = `v${version.version}`;
        
        const versionDateEl = document.createElement('span');
        versionDateEl.className = 'version-date';
        versionDateEl.textContent = version.date;
        
        headerEl.appendChild(versionNumberEl);
        headerEl.appendChild(versionDateEl);
        
        const itemsListEl = document.createElement('ul');
        itemsListEl.className = 'changelog-items';
        
        if (version.changes && Array.isArray(version.changes)) {
          version.changes.forEach(change => {
            const itemEl = document.createElement('li');
            itemEl.className = 'changelog-item';
            
            // Flat icon badge per change type (the optional "emoji" field in the data is ignored)
            const knownTypes = { new: ['plus', 'changelogTypeNew'], improved: ['arrow-up', 'changelogTypeImproved'], fixed: ['check', 'changelogTypeFixed'] };
            const typeKey = knownTypes[change.type] ? change.type : 'other';
            const typeEl = document.createElement('span');
            typeEl.className = `changelog-type ${typeKey}`;
            if (knownTypes[typeKey]) {
              typeEl.innerHTML = icon(knownTypes[typeKey][0]);
              typeEl.title = i18n.get(knownTypes[typeKey][1]);
            } else {
              typeEl.textContent = '•';
            }
            
            const textEl = document.createElement('span');
            textEl.textContent = change.text || '';
            
            itemEl.appendChild(typeEl);
            itemEl.appendChild(textEl);
            itemsListEl.appendChild(itemEl);
          });
        }
        
        versionEl.appendChild(headerEl);
        versionEl.appendChild(itemsListEl);
        changelogContent.appendChild(versionEl);
      });
    }
  }

  // Get version from manifest and add to the footer
  const versionInfoElement = getElement('version-info');
  if (versionInfoElement) {
    fetch(chrome.runtime.getURL('manifest.json'))
      .then(response => response.json())
      .then(manifest => {
        versionInfoElement.textContent = `v${manifest.version}`;
      })
      .catch(error => {
        console.error('Error loading manifest:', error);
        versionInfoElement.textContent = i18n.get('versionUnknown') || 'v?.?.?';
      });
  }
  
  // Get form elements
  const yourlsUrlInput = getElement('yourls_url');
  const yourlsKeyInput = getElement('yourls_key');
  const askForKeywordCheckbox = getElement('ask_for_keyword');
  const autoCopyCheckbox = getElement('auto_copy');
  const languageSelect = getElement('language');
  const saveButton = getElement('save_button');
  const testConnectionButton = getElement('test_connection');
  const statusDiv = getElement('status');
  const testResultDiv = getElement('test_result');
  
  // Additional server elements
  const enableAdditionalServerCheckbox = getElement('enable_additional_server');
  const additionalServerSettings = getElement('additional_server_settings');
  const additionalYourlsUrlInput = getElement('additional_yourls_url');
  const additionalYourlsKeyInput = getElement('additional_yourls_key');
  const additionalServerNameInput = getElement('additional_server_name');
  const testAdditionalConnectionButton = getElement('test_additional_connection');
  const testAdditionalResultDiv = getElement('test_additional_result');
  
  // Add event listeners if elements exist
  if (enableAdditionalServerCheckbox && additionalServerSettings) {
    enableAdditionalServerCheckbox.addEventListener('change', function() {
      if (additionalServerSettings) {
        additionalServerSettings.style.display = this.checked ? 'block' : 'none';
      }
    });
  }
  
  // ── Bulk URL Shortener ────────────────────────────────────────────────
  const bulkTextarea = getElement('bulk_urls');
  const bulkShortenBtn = getElement('bulk_shorten_btn');
  const bulkProgress = getElement('bulk_progress');
  const bulkProgressFill = getElement('bulk_progress_fill');
  const bulkProgressText = getElement('bulk_progress_text');
  const bulkResults = getElement('bulk_results');
  const bulkResultsList = getElement('bulk_results_list');
  const bulkResultsCount = getElement('bulk_results_count');
  const bulkCopyAll = getElement('bulk_copy_all');
  const bulkServerSelector = getElement('bulk_server_selector');
  const bulkServerSelect = getElement('bulk_server_select');
  const bulkAdditionalOption = getElement('bulk_additional_option');
  
  // Show bulk server selector if additional server is enabled
  chrome.storage.sync.get(['enable_additional_server', 'additional_server_name'], (s) => {
    if (s.enable_additional_server && bulkServerSelector) {
      bulkServerSelector.style.display = 'block';
      if (bulkAdditionalOption) {
        bulkAdditionalOption.textContent = s.additional_server_name || i18n.get('additionalServerOption');
      }
    }
  });
  
  if (bulkShortenBtn) {
    bulkShortenBtn.addEventListener('click', () => startBulkShorten());
  }
  
  if (bulkCopyAll) {
    bulkCopyAll.addEventListener('click', () => {
      const shortUrls = Array.from(bulkResultsList.querySelectorAll('.bulk-result-short'))
        .map(el => el.textContent)
        .filter(Boolean);
      if (shortUrls.length) {
        clipboardUtils.copyWithFeedback(
          shortUrls.join('\n'),
          bulkCopyAll,
          i18n.get('copiedButton') || 'Copied!',
          i18n.get('bulkCopyAll') || 'Copy All'
        );
      }
    });
  }
  
  async function startBulkShorten() {
    if (!bulkTextarea) return;
    
    const lines = bulkTextarea.value.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return;
    
    // Filter valid URLs
    const urls = lines.filter(l => urlUtils.isValid(l));
    if (!urls.length) return;
    
    // Get server settings
    const settings = await new Promise(resolve => {
      chrome.storage.sync.get([
        'yourls_url', 'yourls_key',
        'additional_yourls_url', 'additional_yourls_key',
        'enable_additional_server'
      ], resolve);
    });
    
    const useBulkAdditional = bulkServerSelect && bulkServerSelect.value === 'additional' &&
      settings.enable_additional_server;
    const baseUrl = (useBulkAdditional ? settings.additional_yourls_url : settings.yourls_url) || '';
    const apiKey = (useBulkAdditional ? settings.additional_yourls_key : settings.yourls_key) || '';
    
    if (!baseUrl || !apiKey) return;
    
    const sanitizedBase = baseUrl.trim().replace(/\/$/, '');
    const apiUrl = `${sanitizedBase}/yourls-api.php`;
    
    // UI: show progress, disable button
    bulkShortenBtn.disabled = true;
    bulkShortenBtn.textContent = i18n.get('bulkProcessing') || 'Processing...';
    if (bulkProgress) bulkProgress.style.display = 'flex';
    if (bulkResults) bulkResults.style.display = 'none';
    if (bulkResultsList) bulkResultsList.innerHTML = '';
    
    const results = [];
    
    try {
      for (let i = 0; i < urls.length; i++) {
        // Update progress
        const pct = Math.round(((i + 1) / urls.length) * 100);
        if (bulkProgressFill) bulkProgressFill.style.width = `${pct}%`;
        if (bulkProgressText) bulkProgressText.textContent = `${i + 1} / ${urls.length}`;
        
        try {
          const data = await apiUtils.request(apiUrl, {
            signature: apiKey,
            action: 'shorturl',
            format: 'json',
            url: urls[i]
          });
          
          // Success, or "already shortened" (error:url) which still carries the existing short URL
          const result = apiUtils.getShortUrl(data);
          if (result) {
            results.push({ url: urls[i], shortUrl: result.shortUrl, ok: true, existed: result.alreadyExisted });
          } else {
            results.push({ url: urls[i], error: apiUtils.describeError(data, i18n), ok: false });
          }
        } catch (e) {
          results.push({ url: urls[i], error: e.message || 'Error', ok: false });
        }
      }
    } finally {
      // Render results and always restore the UI, even if something unexpected threw
      renderBulkResults(results);
      bulkShortenBtn.disabled = false;
      bulkShortenBtn.textContent = i18n.get('bulkShortenButton') || 'Shorten All';
      if (bulkProgress) bulkProgress.style.display = 'none';
    }
  }
  
  function renderBulkResults(results) {
    if (!bulkResults || !bulkResultsList) return;
    
    const successCount = results.filter(r => r.ok).length;
    const totalCount = results.length;
    
    if (bulkResultsCount) {
      bulkResultsCount.textContent = `${successCount} / ${totalCount} ${i18n.get('bulkSuccessLabel') || 'shortened'}`;
    }
    
    bulkResultsList.innerHTML = results.map(r => {
      if (r.ok) {
        const safeOriginal = domUtils.sanitize(r.url);
        const safeShort = domUtils.sanitize(r.shortUrl);
        const existedTitle = r.existed ? domUtils.sanitize(i18n.get('urlAlreadyExisted')) : '';
        return `<div class="bulk-result-item success">
          <span class="bulk-result-original" title="${safeOriginal}">${safeOriginal}</span>
          <span class="bulk-result-short"${r.existed ? ` title="${existedTitle}"` : ''}>${safeShort}</span>
          <button class="bulk-result-copy" data-url="${safeShort}" title="${domUtils.sanitize(i18n.get('copyLinkTitle') || 'Copy')}" aria-label="${domUtils.sanitize(i18n.get('copyLinkTitle') || 'Copy')} ${safeShort}">${ICON_COPY}</button>
        </div>`;
      } else {
        const safeOriginal = domUtils.sanitize(r.url);
        const safeError = domUtils.sanitize(r.error);
        return `<div class="bulk-result-item error">
          <span class="bulk-result-original" title="${safeOriginal}">${safeOriginal}</span>
          <span class="bulk-result-error-text">${safeError}</span>
        </div>`;
      }
    }).join('');
    
    // Attach copy handlers
    bulkResultsList.querySelectorAll('.bulk-result-copy').forEach(btn => {
      btn.addEventListener('click', () => {
        const url = btn.getAttribute('data-url');
        copyToClipboard(url, btn);
      });
    });
    
    bulkResults.style.display = 'block';
  }
  
  // Populate language dropdown
  if (languageSelect) {
    const languages = i18n.getAvailableLanguages();
    
    // Clear any existing options first
    languageSelect.innerHTML = '';
    
    languages.forEach(lang => {
      const option = document.createElement('option');
      option.value = lang.code;
      option.textContent = lang.name;
      languageSelect.appendChild(option);
    });
    
    // Set current language
    languageSelect.value = i18n.getCurrentLanguage();
    
    // Handle language change
    languageSelect.addEventListener('change', async () => {
      const newLang = languageSelect.value;
      await i18n.changeLanguage(newLang);
      applyDocumentLanguage();
      
      // Set RTL direction if needed
      if (i18n.isRtl()) {
        document.documentElement.setAttribute('dir', 'rtl');
      } else {
        document.documentElement.setAttribute('dir', 'ltr');
      }
      
      // Re-apply all translations
      applyTranslations();
      
      // Clear changelog cache and reload if general tab is active
      changelogCache = {};
      const generalTab = getElement('general');
      if (generalTab && generalTab.classList.contains('active')) {
        setTimeout(() => loadChangelogData(), 100);
      }
    });
  }
  
  // Dashboard functionality
  const refreshDashboardButton = getElement('refresh_dashboard');
  const dashboardServerSelect = getElement('dashboard-server-select');
  const serverToggle = getElement('server-toggle');
  const dashboardAdditionalOption = getElement('dashboard-additional-option');
  
  let currentDashboardServer = 'primary';
  
  if (refreshDashboardButton) {
    refreshDashboardButton.addEventListener('click', () => {
      loadDashboardData(true); // true = force refresh
    });
  }
  
  // Handle dashboard server selection
  if (dashboardServerSelect) {
    dashboardServerSelect.addEventListener('change', function() {
      currentDashboardServer = this.value;
      loadDashboardData();
    });
  }
  
  // Function to setup dashboard server selector
  function setupDashboardServerSelector(settings) {
    if (!serverToggle || !dashboardAdditionalOption) {
      return; // Exit if elements don't exist
    }
    
    if (settings.enable_additional_server && 
        settings.additional_yourls_url && 
        settings.additional_yourls_key) {
      serverToggle.style.display = 'flex';
      dashboardAdditionalOption.textContent = settings.additional_server_name || 
                                              i18n.get('additionalServerOption');
    } else {
      serverToggle.style.display = 'none';
      currentDashboardServer = 'primary';
      if (dashboardServerSelect) {
        dashboardServerSelect.value = 'primary';
      }
    }
  }
  
  // Function to animate counter values with optimized rendering
  function animateCounter(element, start, end, duration = 1000) {
    if (!element) return;
    
    // Also covers start === end, otherwise a value of 0 would leave the "-" placeholder in place
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (start === end || prefersReducedMotion || (Math.abs(end - start) < 5)) {
      element.textContent = typeof end === 'number' && end % 1 !== 0 ? 
        end.toFixed(1) : 
        end.toLocaleString();
      element.classList.add('animate');
      return;
    }
    
    const startTime = performance.now();
    const isDecimal = end.toString().includes('.');
    
    // Use requestAnimationFrame for smooth animation
    function updateCounter() {
      // performance.now() instead of the rAF timestamp, which can be older than startTime
      const elapsed = performance.now() - startTime;
      // never go below 0
      const progress = Math.min(Math.max(elapsed / duration, 0), 1);
      
      // Easing function for smooth animation
      const easeOutQuart = 1 - Math.pow(1 - progress, 4);
      const current = start + (end - start) * easeOutQuart;
      
      if (isDecimal) {
        element.textContent = current.toFixed(1);
      } else {
        element.textContent = Math.floor(current).toLocaleString();
      }
      
      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        element.textContent = isDecimal ? end.toFixed(1) : end.toLocaleString();
        element.classList.add('animate');
      }
    }
    
    requestAnimationFrame(updateCounter);
  }
  
  // Add a 30-second cache for dashboard data
  const dashboardCache = {
    primary: { data: null, timestamp: 0 },
    additional: { data: null, timestamp: 0 }
  };
  
  // Dashboard loading timeout ID for cancellation
  let dashboardTimeout = null;
  
  // Reset the dashboard loading state (button + pending timeout)
  function resetDashboardState() {
    if (refreshDashboardButton) {
      refreshDashboardButton.classList.remove('loading');
      refreshDashboardButton.disabled = false;
    }
    
    if (dashboardTimeout) {
      clearTimeout(dashboardTimeout);
      dashboardTimeout = null;
    }
  }
  
  function loadDashboardData(forceRefresh = false) {
    const totalLinksEl = getElement('total_links');
    const totalClicksEl = getElement('total_clicks');
    const avgClicksEl = getElement('avg_clicks');
    const serverStatusEl = getElement('server_status');
    const recentLinksList = getElement('recent_links_list');
    
    // Check if dashboard elements exist (user might not be on dashboard tab)
    if (!totalLinksEl || !totalClicksEl || !avgClicksEl || !serverStatusEl || !recentLinksList) {
      return; // Exit if dashboard elements don't exist
    }
    
    // Cancel any pending dashboard timeout
    if (dashboardTimeout) {
      clearTimeout(dashboardTimeout);
    }
    
    // Add loading class to refresh button if it exists
    if (refreshDashboardButton) {
      refreshDashboardButton.classList.add('loading');
      // Disable button during loading
      refreshDashboardButton.disabled = true;
    }
    
    // Show loading state
    totalLinksEl.textContent = '-';
    totalClicksEl.textContent = '-';
    avgClicksEl.textContent = '-';
    serverStatusEl.textContent = i18n.get('loading') || 'Loading...';
    
    recentLinksList.innerHTML = `<div class="loading-state">${i18n.get('loadingDashboard') || 'Loading dashboard data...'}</div>`;
    
    // Get current settings
    chrome.storage.sync.get([
      'yourls_url', 
      'yourls_key',
      'additional_yourls_url',
      'additional_yourls_key',
      'enable_additional_server'
    ], (settings) => {
      if (chrome.runtime.lastError) {
        console.error('Error loading settings:', chrome.runtime.lastError);
        showDashboardError(i18n.get('errorLoadingSettings') || 'Error loading settings');
        return;
      }
      
      // Setup server selector
      setupDashboardServerSelector(settings);
      
      // Determine which server to use
      const useAdditional = currentDashboardServer === 'additional' && 
        settings.enable_additional_server && 
        settings.additional_yourls_url && 
        settings.additional_yourls_key;
      
      const baseUrl = useAdditional ? settings.additional_yourls_url : settings.yourls_url;
      const apiKey = useAdditional ? settings.additional_yourls_key : settings.yourls_key;
      
      if (!baseUrl || !apiKey) {
        showDashboardError(i18n.get('errorMissingSettings') || 'Missing server settings');
        return;
      }
      
      // Check cache first if not forcing refresh
      const cacheKey = useAdditional ? 'additional' : 'primary';
      const now = Date.now();
      const cacheTTL = 30000; // 30 seconds
      
      if (!forceRefresh && 
          dashboardCache[cacheKey].data && 
          (now - dashboardCache[cacheKey].timestamp) < cacheTTL) {
        // Use cached data (rendering also resets the loading state of the refresh button)
        renderDashboardData(dashboardCache[cacheKey].data, baseUrl);
        return;
      }
      
      // Format API URL correctly
      const apiUrl = baseUrl.endsWith('/') ? 
        `${baseUrl}yourls-api.php` : 
        `${baseUrl}/yourls-api.php`;
      
      // The "stats" action returns the global stats AND a list of links. With filter=last the
      // list contains the most recently created links (filter=top would be the most clicked).
      const recentParams = { signature: apiKey, action: 'stats', filter: 'last', limit: '10', format: 'json' };
      const plainParams = { signature: apiKey, action: 'stats', format: 'json' };
      
      apiUtils.request(apiUrl, recentParams)
        .catch(() => null)
        // Fallback for servers that reject the filter: plain stats without a link list
        .then(data => (data && data.stats) ? data : apiUtils.request(apiUrl, plainParams))
        .then(data => {
          if (!data || !data.stats) {
            throw new Error(data && data.message ? data.message : 'No stats in response');
          }
          
          const responseData = {
            stats: data.stats,
            links: data.links || {}
          };
          
          // Cache the data
          dashboardCache[cacheKey].data = responseData;
          dashboardCache[cacheKey].timestamp = now;
          
          renderDashboardData(responseData, baseUrl);
        })
        .catch(error => {
          console.error('Dashboard error:', error);
          showDashboardError(i18n.get('dashboardError') || 'Unable to load dashboard data');
        });
    });
    
    // Set timeout for long-running requests
    dashboardTimeout = setTimeout(() => {
      showDashboardError(i18n.get('dashboardTimeout') || 'Dashboard request timed out');
    }, 15000); // 15-second timeout
  }
  
  // Separate function to render dashboard data
  function renderDashboardData(data, baseUrl) {
    const dashboardContent = getElement('dashboard_content');
    const dashboardError = getElement('dashboard_error');
    const totalLinksEl = getElement('total_links');
    const totalClicksEl = getElement('total_clicks');
    const avgClicksEl = getElement('avg_clicks');
    const serverStatusEl = getElement('server_status');
    const recentLinksList = getElement('recent_links_list');
    
    if (!totalLinksEl || !totalClicksEl || !avgClicksEl || !serverStatusEl) return;
    
    const stats = data.stats;
    
    // Animate counters with new values
    if (totalLinksEl) {
      const totalLinks = parseInt(stats.total_links) || 0;
      const currentLinks = parseInt(totalLinksEl.textContent.replace(/[,\s-]/g, '')) || 0;
      animateCounter(totalLinksEl, currentLinks, totalLinks, 800);
    }
    
    if (totalClicksEl) {
      const totalClicks = parseInt(stats.total_clicks) || 0;
      const currentClicks = parseInt(totalClicksEl.textContent.replace(/[,\s-]/g, '')) || 0;
      animateCounter(totalClicksEl, currentClicks, totalClicks, 1000);
    }
    
    if (avgClicksEl) {
      const avgClicks = stats.total_links > 0 ? 
        parseFloat(stats.total_clicks) / parseFloat(stats.total_links) : 0;
      const currentAvg = parseFloat(avgClicksEl.textContent.replace(/[,\s-]/g, '')) || 0;
      animateCounter(avgClicksEl, currentAvg, avgClicks, 600);
    }
    
    if (serverStatusEl) {
      serverStatusEl.textContent = i18n.get('serverOnline') || 'Online';
      serverStatusEl.style.color = 'var(--color-emerald-600)';
    }
    
    if (dashboardContent) dashboardContent.style.display = 'block';
    if (dashboardError) dashboardError.style.display = 'none';
    
    // Render the links
    renderRecentLinks(data.links, recentLinksList);
    
    // Done: re-enable the refresh button and clear any pending timeout
    resetDashboardState();
  }
  
  // Separate function to render links
  function renderRecentLinks(links, recentLinksList) {
    if (!recentLinksList) return;
    
    if (!links || Object.keys(links).length === 0) {
        recentLinksList.innerHTML = `<div class="loading-state">${i18n.get('noLinksFound') || 'No links found'}</div>`;
      return;
    }
    
    // Convert to array and sort by timestamp (newest first)
    const linksArray = Object.values(links);
    
    if (linksArray.length === 0) {
      recentLinksList.innerHTML = `<div class="loading-state">${i18n.get('noLinksFound') || 'No links found'}</div>`;
      return;
    }
    
    // Sort by timestamp (newest first) and take first 10
    const sortedLinks = linksArray
      .sort((a, b) => {
        // Handle missing timestamps gracefully - try different timestamp fields
        const getTimestamp = (link) => {
          if (link.timestamp) return new Date(link.timestamp);
          if (link.date_created) return new Date(link.date_created);
          if (link.date) return new Date(link.date);
          if (link.id) return new Date(parseInt(link.id) * 1000); // Fallback using ID as timestamp
          return new Date(0);
        };
        
        const timeA = getTimestamp(a);
        const timeB = getTimestamp(b);
        return timeB - timeA;
      })
      .slice(0, 10);
    
    // Build HTML with template literal for better performance
    recentLinksList.innerHTML = '';
    
    const fragment = document.createDocumentFragment();
    
    sortedLinks.forEach((link) => {
      // Handle different link data structures from different YOURLS versions
      const shortUrl = link.shorturl || link.short_url || link.url_short || '';
      const longUrl = link.url || link.long_url || link.url_long || '';
      const clicks = parseInt(link.clicks) || 0;
      
      // Sanitize data to prevent XSS
      const sanitizedShortUrl = domUtils.sanitize(shortUrl);
      const sanitizedUrl = domUtils.sanitize(longUrl);
      
      if (!sanitizedShortUrl && !sanitizedUrl) {
        console.warn('Skipping link with no URL data:', link);
        return;
      }
      
      const linkItem = document.createElement('div');
      linkItem.className = 'link-item';
      linkItem.innerHTML = `
        <div class="link-content">
          <div class="link-short">${sanitizedShortUrl || 'N/A'}</div>
          <div class="link-url">${sanitizedUrl || 'N/A'}</div>
        </div>
        <div class="link-actions">
          <div class="link-clicks">${clicks} ${i18n.get('clicks') || 'clicks'}</div>
          ${sanitizedShortUrl ? `
            <button class="copy-button" 
                    data-url="${sanitizedShortUrl}" 
                    title="${i18n.get('copyLinkTitle') || 'Copy short URL'}" 
                    aria-label="${i18n.get('copyLinkTitle') || 'Copy'} ${sanitizedShortUrl}">
              ${ICON_COPY}
            </button>
          ` : ''}
        </div>
      `;
      
      fragment.appendChild(linkItem);
    });
    
    if (fragment.children.length === 0) {
      recentLinksList.innerHTML = `<div class="loading-state">${i18n.get('noLinksFound') || 'No links found'}</div>`;
      return;
    }
    
    recentLinksList.appendChild(fragment);
    // Add copy functionality to buttons
    const copyButtons = recentLinksList.querySelectorAll('.copy-button');
    if (copyButtons.length > 0) {
      copyButtons.forEach(btn => {
        btn.addEventListener('click', function() {
          const url = this.dataset.url;
          copyToClipboard(url, this);
        });
      });
    }
  }
  
  // Copy to clipboard function using shared utility
  function copyToClipboard(text, button) {
    if (!button || !text) return;
    
    clipboardUtils.copy(text)
      .then(() => {
        button.classList.add('copied');
        button.innerHTML = ICON_CHECK;
        button.setAttribute('aria-label', `${i18n.get('copiedLinkTitle') || 'Copied'} ${text}`);
        
        setTimeout(() => {
          if (!button || !button.classList) return;
          button.classList.remove('copied');
          button.innerHTML = ICON_COPY;
          button.setAttribute('aria-label', `${i18n.get('copyLinkTitle') || 'Copy'} ${text}`);
        }, 2000);
      })
      .catch(err => {
        console.error('Copy failed:', err);
      });
  }
  
  // Load settings
  loadSettings();
  
  // Save settings when the save button is clicked
  if (saveButton) {
    // Never pass saveSettings directly: the click event would be mistaken for the isAutoSave flag
    saveButton.addEventListener('click', () => {
      saveSettings(false).catch(() => { /* already reported to the user via showStatus */ });
    });
  }
  
  // Test connection when the test button is clicked
  if (testConnectionButton) {
    testConnectionButton.addEventListener('click', () => testConnection(false));
  }
  
  // Test additional connection
  if (testAdditionalConnectionButton) {
    testAdditionalConnectionButton.addEventListener('click', () => testConnection(true));
  }
  
  // Auto-save functionality
  let autoSaveTimeout = null;
  let isAutoSaving = false;
  
  // Debounced auto-save function
  function scheduleAutoSave() {
    // Only auto-save if the feature is enabled
    chrome.storage.sync.get(['auto_save_settings'], (result) => {
      if (result.auto_save_settings === false) {
        return; // Auto-save is disabled
      }
      
      // Clear existing timeout
      if (autoSaveTimeout) {
        clearTimeout(autoSaveTimeout);
      }
      
      // Schedule new auto-save after 2 seconds of inactivity
      autoSaveTimeout = setTimeout(() => {
        autoSaveSettings();
      }, 2000);
    });
  }
  
  // Auto-save function
  function autoSaveSettings() {
    if (isAutoSaving) return; // Prevent multiple simultaneous saves
    
    isAutoSaving = true;
    showAutoSaveIndicator('saving');
    
    // Use the existing saveSettings function but with auto-save flag
    saveSettings(true).then((saved) => {
      if (!saved) {
        // Form is incomplete/invalid (e.g. still typing) - silently skip instead of saving junk
        hideAutoSaveIndicator();
        return;
      }
      showAutoSaveIndicator('saved');
      setTimeout(() => {
        hideAutoSaveIndicator();
      }, 2000);
    }).catch((error) => {
      console.error('Auto-save failed:', error);
      showAutoSaveIndicator('error');
      setTimeout(() => {
        hideAutoSaveIndicator();
      }, 3000);
    }).finally(() => {
      isAutoSaving = false;
    });
  }
  
  // Visual feedback functions
  function showAutoSaveIndicator(state) {
    let indicator = getOrCreateElement('auto-save-indicator', 'div', 'auto-save-indicator');
    
    // If element was just created, we need to insert it into the DOM
    if (!indicator.parentNode) {
      // Insert after the save button
      const saveButton = getElement('save_button');
      if (saveButton && saveButton.parentNode) {
        saveButton.parentNode.insertBefore(indicator, saveButton.nextSibling);
      } else {
        // Fallback: append to the first card in servers section
        const serversSection = document.getElementById('servers');
        const firstCard = serversSection ? serversSection.querySelector('.card') : null;
        if (firstCard) {
          firstCard.appendChild(indicator);
        } else {
          console.warn('Could not find suitable parent for auto-save indicator');
          return;
        }
      }
    }
    
    indicator.style.display = 'flex';
    indicator.className = `auto-save-indicator auto-save-${state}`;
    
    switch (state) {
      case 'saving':
        indicator.innerHTML = `
          <svg class="auto-save-icon spinning" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 12a9 9 0 11-6.219-8.56"/>
          </svg>
          <span>${i18n.get('autoSaving') || 'Auto-saving...'}</span>
        `;
        break;
      case 'saved':
        indicator.innerHTML = `
          <svg class="auto-save-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20,6 9,17 4,12"/>
          </svg>
          <span>${i18n.get('autoSaved') || 'Settings saved automatically'}</span>
        `;
        break;
      case 'error':
        indicator.innerHTML = `
          <svg class="auto-save-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="15" y1="9" x2="9" y2="15"/>
            <line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
          <span>${i18n.get('autoSaveError') || 'Auto-save failed'}</span>
        `;
        break;
    }
  }
  
  function hideAutoSaveIndicator() {
    const indicator = document.getElementById('auto-save-indicator');
    if (indicator) {
      indicator.style.display = 'none';
    }
  }
  
  // Add change listeners to form elements for auto-save
  function setupAutoSaveListeners() {
    const formElements = [
      'yourls_url',
      'yourls_key', 
      'ask_for_keyword',
      'auto_copy',
      'language',
      'enable_additional_server',
      'additional_yourls_url',
      'additional_yourls_key',
      'additional_server_name'
    ];
    
    formElements.forEach(elementId => {
      const element = getElement(elementId);
      if (element) {
        const eventType = element.type === 'checkbox' ? 'change' : 'input';
        element.addEventListener(eventType, () => {
          scheduleAutoSave();
        });
      }
    });
  }
  
  // Setup auto-save listeners after loading settings
  setTimeout(() => {
    setupAutoSaveListeners();
  }, 500);
  
  // Function to load settings
  function loadSettings() {
    chrome.storage.sync.get([
      'yourls_url', 
      'yourls_key', 
      'ask_for_keyword', 
      'auto_copy', 
      'language', 
      'enable_additional_server',
      'additional_yourls_url',
      'additional_yourls_key',
      'additional_server_name',
      'auto_save_settings' // Add auto-save setting
    ], (items) => {
      if (chrome.runtime.lastError) {
        console.error('Error loading settings:', chrome.runtime.lastError);
        showStatus(i18n.get('errorLoadingSettings') || 'Error loading settings', 'error');
        return;
      }
      
      if (items.yourls_url && yourlsUrlInput) {
        yourlsUrlInput.value = items.yourls_url;
      }
      if (items.yourls_key && yourlsKeyInput) {
        yourlsKeyInput.value = items.yourls_key;
      }
      if (items.ask_for_keyword !== undefined && askForKeywordCheckbox) {
        askForKeywordCheckbox.checked = items.ask_for_keyword;
      }
      if (items.auto_copy !== undefined && autoCopyCheckbox) {
        autoCopyCheckbox.checked = items.auto_copy;
      }
      if (items.language && languageSelect) {
        languageSelect.value = items.language;
      }
      
      // Load additional server settings with null checks
      if (items.enable_additional_server !== undefined && enableAdditionalServerCheckbox) {
        enableAdditionalServerCheckbox.checked = items.enable_additional_server;
        
        if (additionalServerSettings) {
          additionalServerSettings.style.display = items.enable_additional_server ? 'block' : 'none';
        }
      }
      if (items.additional_yourls_url && additionalYourlsUrlInput) {
        additionalYourlsUrlInput.value = items.additional_yourls_url;
      }
      if (items.additional_yourls_key && additionalYourlsKeyInput) {
        additionalYourlsKeyInput.value = items.additional_yourls_key;
      }
      if (items.additional_server_name && additionalServerNameInput) {
        additionalServerNameInput.value = items.additional_server_name;
      }
      
      // Load auto-save setting (default to true)
      const autoSaveCheckbox = getElement('auto_save_settings');
      if (autoSaveCheckbox) {
        autoSaveCheckbox.checked = items.auto_save_settings !== false; // Default to true
      }
      
      // Setup dashboard server selector when settings are loaded
      setupDashboardServerSelector(items);
    });
  }
  
  // Resolves to true when the settings were saved and to false when validation failed
  // (nothing is saved then). Rejects only if the storage write itself fails.
  function saveSettings(isAutoSave = false) {
    // Only an explicit `true` counts as auto-save (never a DOM event object)
    isAutoSave = isAutoSave === true;
    
    // Report a validation problem (manual save only) and resolve with false
    const invalid = (message) => {
      if (!isAutoSave) {
        showStatus(message, 'error');
      }
      return Promise.resolve(false);
    };
    
    // Check if required elements exist before accessing their values
    if (!yourlsUrlInput || !yourlsKeyInput || !askForKeywordCheckbox || 
        !autoCopyCheckbox || !languageSelect || !enableAdditionalServerCheckbox) {
      console.error('Required form elements not found');
      return Promise.resolve(false);
    }
    
    const yourlsUrl = yourlsUrlInput.value.trim();
    const yourlsKey = yourlsKeyInput.value.trim();
    const askForKeyword = askForKeywordCheckbox.checked;
    const autoCopy = autoCopyCheckbox.checked;
    const language = languageSelect.value;
    const enableAdditionalServer = enableAdditionalServerCheckbox.checked;
    
    // Validate primary URL
    if (!yourlsUrl) {
      return invalid(i18n.get('errorUrlRequired'));
    }
    if (!urlUtils.isValid(yourlsUrl)) {
      return invalid(i18n.get('errorInvalidUrl'));
    }
    
    // Validate primary key
    if (!yourlsKey) {
      return invalid(i18n.get('errorTokenRequired'));
    }
    
    // Ensure URL has a trailing slash
    const formattedUrl = yourlsUrl.endsWith('/') ? yourlsUrl : `${yourlsUrl}/`;
    
    // Validate additional server settings if enabled
    let formattedAdditionalUrl = '';
    if (enableAdditionalServer) {
      if (!additionalYourlsUrlInput || !additionalYourlsKeyInput || !additionalServerNameInput) {
        return invalid('Additional server form elements not found');
      }
      
      const additionalYourlsUrl = additionalYourlsUrlInput.value.trim();
      const additionalYourlsKey = additionalYourlsKeyInput.value.trim();
      const additionalServerName = additionalServerNameInput.value.trim();
      
      if (!additionalYourlsUrl) {
        return invalid(i18n.get('errorAdditionalUrlRequired'));
      }
      if (!urlUtils.isValid(additionalYourlsUrl)) {
        return invalid(i18n.get('errorInvalidUrl'));
      }
      
      if (!additionalYourlsKey) {
        return invalid(i18n.get('errorAdditionalTokenRequired'));
      }
      
      if (!additionalServerName) {
        return invalid(i18n.get('errorAdditionalServerNameRequired'));
      }
      
      // Ensure URL has a trailing slash
      formattedAdditionalUrl = additionalYourlsUrl.endsWith('/') ? additionalYourlsUrl : `${additionalYourlsUrl}/`;
    }
    
    // Save settings
    const settings = {
      'yourls_url': formattedUrl,
      'yourls_key': yourlsKey,
      'ask_for_keyword': askForKeyword,
      'auto_copy': autoCopy,
      'language': language,
      'enable_additional_server': enableAdditionalServer
    };
    
    // Add auto-save setting
    const autoSaveCheckbox = getElement('auto_save_settings');
    if (autoSaveCheckbox) {
      settings['auto_save_settings'] = autoSaveCheckbox.checked;
    }
    
    // Only save additional server settings if enabled
    if (enableAdditionalServer) {
      settings['additional_yourls_url'] = formattedAdditionalUrl;
      settings['additional_yourls_key'] = additionalYourlsKeyInput.value.trim();
      settings['additional_server_name'] = additionalServerNameInput.value.trim();
    }
    
    return new Promise((resolve, reject) => {
      chrome.storage.sync.set(settings, () => {
        if (chrome.runtime.lastError) {
          const errorMsg = i18n.get('errorSavingSettings') || 'Error saving settings';
          if (!isAutoSave) {
            showStatus(errorMsg, 'error');
          }
          console.error('Error saving settings:', chrome.runtime.lastError);
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          if (!isAutoSave) {
            showStatus(i18n.get('settingsSaved'), 'success');
          }
          // Update dashboard/analytics server selectors after saving settings
          setupDashboardServerSelector(settings);
          setupAnalyticsServerSelector(settings);
          resolve(true);
        }
      });
    });
  }
  
  function testConnection(isAdditional = false) {
    const yourlsUrl = isAdditional ? 
      (additionalYourlsUrlInput ? additionalYourlsUrlInput.value.trim() : '') : 
      (yourlsUrlInput ? yourlsUrlInput.value.trim() : '');
    const yourlsKey = isAdditional ? 
      (additionalYourlsKeyInput ? additionalYourlsKeyInput.value.trim() : '') : 
      (yourlsKeyInput ? yourlsKeyInput.value.trim() : '');
    const resultDiv = isAdditional ? testAdditionalResultDiv : testResultDiv;
    const testButton = isAdditional ? testAdditionalConnectionButton : testConnectionButton;
    
    if (!yourlsUrl || !yourlsKey) {
      showTestResult(i18n.get('errorUrlRequired'), 'error', resultDiv);
      return;
    }
    
    if (!urlUtils.isValid(yourlsUrl)) {
      showTestResult(i18n.get('errorInvalidUrl'), 'error', resultDiv);
      return;
    }
    
    // Format URL correctly
    const baseUrl = yourlsUrl.endsWith('/') ? yourlsUrl : `${yourlsUrl}/`;
    const apiUrl = `${baseUrl}yourls-api.php`;
    
    const resetTestButton = () => {
      if (testButton) {
        testButton.disabled = false;
        testButton.textContent = i18n.get(isAdditional ? 'testAdditionalConnectionButton' : 'testConnectionButton');
      }
    };
    
    // Disable button and show testing message
    if (testButton) {
      testButton.disabled = true;
      testButton.textContent = i18n.get('testingConnection') || 'Testing...';
    }
    
    showTestResult(i18n.get('testingConnection'), '', resultDiv);
    
    // Set timeout for long-running requests; a late response must not overwrite the timeout message
    let finished = false;
    const testTimeout = setTimeout(() => {
      finished = true;
      resetTestButton();
      showTestResult(i18n.get('connectionTimeout') || 'Connection timed out', 'error', resultDiv);
    }, 10000); // 10-second timeout
    
    // Send test request through the shared API helper (background script avoids CORS issues)
    apiUtils.request(apiUrl, { signature: yourlsKey, action: 'stats', format: 'json' })
      .then(data => {
        if (finished) return;
        
        if (data && data.stats) {
          showTestResult(i18n.get('connectionSuccess'), 'success', resultDiv);
        } else if (data && (data.status === 'fail' || data.message || data.errorCode)) {
          // YOURLS answered with an error, e.g. a wrong signature ("Please log in", HTTP 403).
          // The text is escaped because the result is rendered as HTML.
          const errorMessage = domUtils.sanitize(apiUtils.describeError(data, i18n));
          showTestResult(i18n.get('connectionFailed', { error: errorMessage }), 'error', resultDiv);
        } else if (data && data.status === 'success') {
          showTestResult(i18n.get('connectionSuccess'), 'success', resultDiv);
        } else {
          showTestResult(i18n.get('unexpectedFormat'), 'error', resultDiv);
          console.log('YOURLS API response:', data);
        }
      })
      .catch(error => {
        if (finished) return;
        console.error('Connection test error:', error);
        showTestResult(i18n.get('connectionFailedGeneric'), 'error', resultDiv);
      })
      .finally(() => {
        clearTimeout(testTimeout);
        if (!finished) resetTestButton();
        finished = true;
      });
  }
  
  // Enhanced status message display
  function showStatus(message, type) {
    if (!statusDiv) {
      console.warn('Status div not found');
      return;
    }
    
    statusDiv.textContent = message;
    statusDiv.className = `status-message status-${type}`;
    
    // Make sure the message is visible by scrolling to it
    statusDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    // Clear the status after a few seconds
    setTimeout(() => {
      if (statusDiv) {
        statusDiv.textContent = '';
        statusDiv.className = '';
      }
    }, 4000);
  }
  
  function showTestResult(message, type, resultDiv) {
    if (!resultDiv) {
      console.warn('Result div not found');
      return;
    }
    
    resultDiv.innerHTML = message;
    resultDiv.className = `status-message status-${type}`;
    
    // Make sure the message is visible
    resultDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  
  function showDashboardError(message) {
    const dashboardContent = getElement('dashboard_content');
    const dashboardError = getElement('dashboard_error');
    const dashboardErrorText = dashboardError ? dashboardError.querySelector('p') : null;
    
    if (dashboardContent) dashboardContent.style.display = 'none';
    if (dashboardError) dashboardError.style.display = 'block';
    if (dashboardErrorText) dashboardErrorText.textContent = message;
    
    // Also reset the refresh button
    if (refreshDashboardButton) {
      refreshDashboardButton.disabled = false;
      refreshDashboardButton.classList.remove('loading');
    }
  }
  
  // Analytics functionality
  const refreshAnalyticsButton = getElement('refresh_analytics');
  const exportAnalyticsButton = getElement('export_analytics');
  const analyticsServerSelect = getElement('analytics-server-select');
  const analyticsServerToggle = getElement('analytics-server-toggle');
  const analyticsAdditionalOption = getElement('analytics-additional-option');
  
  let currentAnalyticsServer = 'primary';
  
  if (refreshAnalyticsButton) {
    refreshAnalyticsButton.addEventListener('click', () => {
      loadAnalyticsData(true); // true = force refresh
    });
  }
  
  if (exportAnalyticsButton) {
    exportAnalyticsButton.addEventListener('click', exportAnalyticsData);
  }
  
  // Handle analytics server selection
  if (analyticsServerSelect) {
    analyticsServerSelect.addEventListener('change', function() {
      currentAnalyticsServer = this.value;
      loadAnalyticsData();
    });
  }
  
  // Function to setup analytics server selector
  function setupAnalyticsServerSelector(settings) {
    if (!analyticsServerToggle || !analyticsAdditionalOption) {
      return;
    }
    
    if (settings.enable_additional_server && 
        settings.additional_yourls_url && 
        settings.additional_yourls_key) {
      analyticsServerToggle.style.display = 'flex';
      analyticsAdditionalOption.textContent = settings.additional_server_name || 
                                              i18n.get('additionalServerOption');
    } else {
      analyticsServerToggle.style.display = 'none';
      currentAnalyticsServer = 'primary';
      if (analyticsServerSelect) {
        analyticsServerSelect.value = 'primary';
      }
    }
  }
  
  // Analytics data cache with 5-minute TTL
  const analyticsCache = {
    primary: { data: null, timestamp: 0 },
    additional: { data: null, timestamp: 0 }
  };
  
  let analyticsTimeout = null;
  
  function loadAnalyticsData(forceRefresh = false) {
    const totalClicksEl = getElement('metric_total_clicks');
    const totalLinksEl = getElement('metric_total_links');
    const avgClicksEl = getElement('metric_avg_clicks');
    const topLinksList = getElement('top_links_list');
    const yourlsVersionEl = getElement('yourls_version');
    const totalUrlsCountEl = getElement('total_urls_count');
    
    // Check if analytics elements exist
    if (!totalClicksEl || !totalLinksEl || !avgClicksEl || !topLinksList) {
      return; // Exit if analytics elements don't exist
    }
    
    // Cancel any pending timeout
    if (analyticsTimeout) {
      clearTimeout(analyticsTimeout);
    }
    
    // Add loading class to refresh button
    if (refreshAnalyticsButton) {
      refreshAnalyticsButton.classList.add('loading');
      refreshAnalyticsButton.disabled = true;
    }
    
    // Show loading state
    totalClicksEl.textContent = '-';
    totalLinksEl.textContent = '-';
    avgClicksEl.textContent = '-';
    if (yourlsVersionEl) yourlsVersionEl.textContent = '-';
    if (totalUrlsCountEl) totalUrlsCountEl.textContent = '-';
    
    topLinksList.innerHTML = `<div class="loading-state">${i18n.get('loadingAnalytics') || 'Loading analytics data...'}</div>`;
    
    // Get current settings
    chrome.storage.sync.get([
      'yourls_url', 
      'yourls_key',
      'additional_yourls_url',
      'additional_yourls_key',
      'enable_additional_server'
    ], (settings) => {
      if (chrome.runtime.lastError) {
        console.error('Error loading settings for analytics:', chrome.runtime.lastError);
        showAnalyticsError(i18n.get('errorLoadingSettings') || 'Error loading settings');
        return;
      }
      
      // Setup server selector
      setupAnalyticsServerSelector(settings);
      
      // Determine which server to use
      const useAdditional = currentAnalyticsServer === 'additional' && 
        settings.enable_additional_server && 
        settings.additional_yourls_url && 
        settings.additional_yourls_key;
      
      const baseUrl = useAdditional ? settings.additional_yourls_url : settings.yourls_url;
      const apiKey = useAdditional ? settings.additional_yourls_key : settings.yourls_key;
      
      if (!baseUrl || !apiKey) {
        showAnalyticsError(i18n.get('errorMissingSettings') || 'Missing server settings');
        return;
      }
      
      // Check cache first if not forcing refresh
      const cacheKey = useAdditional ? 'additional' : 'primary';
      const now = Date.now();
      const cacheTTL = 300000; // 5 minutes
      
      if (!forceRefresh && 
          analyticsCache[cacheKey].data && 
          (now - analyticsCache[cacheKey].timestamp) < cacheTTL) {
        renderAnalyticsData(analyticsCache[cacheKey].data);
        return;
      }
      
      // Format API URL
      const apiUrl = baseUrl.endsWith('/') ? 
        `${baseUrl}yourls-api.php` : 
        `${baseUrl}/yourls-api.php`;
      
      // The "stats" action returns the global stats and a list of links; filter=top makes it the
      // most clicked ones. If a server rejects the filter, fall back to plain stats.
      const topParams = { signature: apiKey, action: 'stats', filter: 'top', limit: '10', format: 'json' };
      const plainParams = { signature: apiKey, action: 'stats', format: 'json' };
      
      apiUtils.request(apiUrl, topParams)
        .catch(() => null)
        .then(data => (data && data.stats) ? data : apiUtils.request(apiUrl, plainParams))
        .then(data => {
          if (!data || !data.stats) {
            throw new Error(data && data.message ? data.message : 'No stats in response');
          }
          
          const combinedData = {
            stats: data.stats,
            topLinks: data.links || {},
            version: data.version || data.stats.version || '',
            timestamp: now
          };
          
          // Cache the data
          analyticsCache[cacheKey].data = combinedData;
          analyticsCache[cacheKey].timestamp = now;
          
          renderAnalyticsData(combinedData);
        })
        .catch(error => {
          console.error('Analytics loading error:', error);
          showAnalyticsError(i18n.get('analyticsError') || 'Unable to load analytics data');
        });
    });
    
    // Set timeout for long-running requests
    analyticsTimeout = setTimeout(() => {
      showAnalyticsError(i18n.get('dashboardTimeout') || 'Analytics request timed out');
    }, 20000); // 20-second timeout
  }
  
  function renderAnalyticsData(data) {
    resetAnalyticsState();
    
    const analyticsContent = getElement('analytics_content');
    const analyticsError = getElement('analytics_error');
    
    if (analyticsContent) analyticsContent.style.display = 'block';
    if (analyticsError) analyticsError.style.display = 'none';
    
    // Only real numbers reported by the server are shown (no estimates)
    displayMetrics(data.stats || {});
    renderTopLinks(data.topLinks);
    renderServerInfo(data);
  }
  
  function displayMetrics(stats) {
    const totalClicks = parseInt(stats.total_clicks) || 0;
    const totalLinks = parseInt(stats.total_links) || 0;
    const avgClicksPerLink = totalLinks > 0 ? totalClicks / totalLinks : 0;
    
    animateCounter(getElement('metric_total_clicks'), 0, totalClicks, 1000);
    animateCounter(getElement('metric_total_links'), 0, totalLinks, 800);
    animateCounter(getElement('metric_avg_clicks'), 0, Math.round(avgClicksPerLink * 10) / 10, 600);
  }
  
  function renderTopLinks(linksData) {
    const topLinksList = getElement('top_links_list');
    if (!topLinksList) return;
    
    const emptyHtml = `
      <div class="analytics-empty">
        <div class="analytics-empty-icon">${icon('chart')}</div>
        <div class="analytics-empty-text">${i18n.get('noAnalyticsData') || 'No analytics data available'}</div>
      </div>
    `;
    
    if (!linksData || typeof linksData !== 'object') {
      topLinksList.innerHTML = emptyHtml;
      return;
    }
    
    const linksArray = Array.isArray(linksData) ? linksData : Object.values(linksData);
    if (linksArray.length === 0) {
      topLinksList.innerHTML = emptyHtml;
      return;
    }
    
    // Sort by clicks and take top 10
    const sortedLinks = linksArray
      .sort((a, b) => (parseInt(b.clicks) || 0) - (parseInt(a.clicks) || 0))
      .slice(0, 10);
    
    // Build HTML
    topLinksList.innerHTML = '';
    const fragment = document.createDocumentFragment();
    
    sortedLinks.forEach((link, index) => {
      const shortUrl = link.shorturl || link.short_url || link.url_short || '';
      const longUrl = link.url || link.long_url || link.url_long || '';
      const clicks = parseInt(link.clicks) || 0;
      
      if (!shortUrl && !longUrl) return;
      
      const linkItem = document.createElement('div');
      linkItem.className = 'analytics-item';
      linkItem.innerHTML = `
        <div class="analytics-item-content">
          <div class="analytics-item-title">${domUtils.sanitize(shortUrl) || 'N/A'}</div>
          <div class="analytics-item-subtitle">${domUtils.sanitize(longUrl) || 'N/A'}</div>
        </div>
        <div class="analytics-item-stats">
          <div class="analytics-item-primary">${clicks.toLocaleString()} ${i18n.get('clicks') || 'clicks'}</div>
          <div class="analytics-item-secondary">#${index + 1}</div>
        </div>
      `;
      
      fragment.appendChild(linkItem);
    });
    
    if (fragment.children.length === 0) {
      topLinksList.innerHTML = emptyHtml;
      return;
    }
    
    topLinksList.appendChild(fragment);
  }
  
  function renderServerInfo(data) {
    const yourlsVersionEl = getElement('yourls_version');
    const totalUrlsCountEl = getElement('total_urls_count');
    const stats = data.stats || {};
    
    // YOURLS only reports its version in some setups; show N/A otherwise
    if (yourlsVersionEl) {
      yourlsVersionEl.textContent = data.version || 'N/A';
    }
    
    // Total URLs
    if (totalUrlsCountEl) {
      animateCounter(totalUrlsCountEl, 0, parseInt(stats.total_links) || 0, 800);
    }
  }
  
  function exportAnalyticsData() {
    // Get the current analytics data from cache instead of using empty analyticsData variable
    const cacheKey = currentAnalyticsServer === 'additional' ? 'additional' : 'primary';
    const cachedData = analyticsCache[cacheKey].data;
    
    if (!cachedData || Object.keys(cachedData).length === 0) {
      alert(i18n.get('noAnalyticsData') || 'No analytics data to export');
      return;
    }
    
    try {
      const dataToExport = {
        exportDate: new Date().toISOString(),
        server: currentAnalyticsServer,
        serverName: currentAnalyticsServer === 'additional' ? 
          (analyticsAdditionalOption ? analyticsAdditionalOption.textContent : 'Additional Server') :
          i18n.get('primaryServerOption'),
        analytics: cachedData,
        summary: {
          totalLinks: cachedData.stats?.total_links || 0,
          totalClicks: cachedData.stats?.total_clicks || 0,
          topLinksCount: cachedData.topLinks && typeof cachedData.topLinks === 'object' ? 
            Object.keys(cachedData.topLinks).length : 0
        }
      };
      
      const blob = new Blob([JSON.stringify(dataToExport, null, 2)], {
        type: 'application/json'
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yourls-analytics-${currentAnalyticsServer}-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('Export failed:', error);
      alert(i18n.get('exportFailed') || 'Export failed. Please try again.');
    }
  }
  
  function resetAnalyticsState() {
    if (refreshAnalyticsButton) {
      refreshAnalyticsButton.classList.remove('loading');
      refreshAnalyticsButton.disabled = false;
    }
    
    if (analyticsTimeout) {
      clearTimeout(analyticsTimeout);
      analyticsTimeout = null;
    }
  }
  
  function showAnalyticsError(message) {
    const analyticsContent = getElement('analytics_content');
    const analyticsError = getElement('analytics_error');
    const analyticsErrorText = analyticsError ? analyticsError.querySelector('p') : null;
    
    if (analyticsContent) analyticsContent.style.display = 'none';
    if (analyticsError) analyticsError.style.display = 'block';
    if (analyticsErrorText) analyticsErrorText.textContent = message;
    
    resetAnalyticsState();
  }
});
