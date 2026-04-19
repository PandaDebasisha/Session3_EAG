document.addEventListener('DOMContentLoaded', () => {
  // Tabs logic
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.add('hidden'));
      tabPanes.forEach(p => p.classList.remove('active'));
      
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.tab);
      target.classList.remove('hidden');
      setTimeout(() => target.classList.add('active'), 10);
    });
  });

  // Settings logic
  const geminiKeyInput = document.getElementById('gemini-key');
  const saveSettingsBtn = document.getElementById('save-settings-btn');
  const settingsStatus = document.getElementById('settings-status');

  // Load existing key
  chrome.storage.local.get(['geminiApiKey'], (result) => {
    if (result.geminiApiKey) {
      geminiKeyInput.value = result.geminiApiKey;
    }
  });

  saveSettingsBtn.addEventListener('click', () => {
    const key = geminiKeyInput.value.trim();
    chrome.storage.local.set({ geminiApiKey: key }, () => {
      settingsStatus.textContent = 'Settings saved successfully!';
      settingsStatus.className = 'status-msg success';
      settingsStatus.classList.remove('hidden');
      setTimeout(() => settingsStatus.classList.add('hidden'), 3000);
    });
  });

  // Action Logic
  const analyzeBtn = document.getElementById('analyze-btn');
  const btnText = analyzeBtn.querySelector('.btn-text');
  const loader = analyzeBtn.querySelector('.loader');
  const resultsContainer = document.getElementById('results-container');
  const resultsContent = document.getElementById('results-content');
  
  analyzeBtn.addEventListener('click', async () => {
    // Basic validation
    const { geminiApiKey } = await chrome.storage.local.get(['geminiApiKey']);
    if (!geminiApiKey) {
      alert("Please set your Gemini API Key in the Settings tab first.");
      document.querySelector('[data-tab="settings"]').click();
      return;
    }

    // Set UI to loading
    analyzeBtn.disabled = true;
    btnText.textContent = "Analyzing...";
    loader.classList.remove('hidden');
    resultsContainer.classList.add('hidden');
    
    // Clear previous logs
    await chrome.storage.local.set({ agentLogs: [] });
    renderLogs([]);

    // Send message to background script to start analysis
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs || tabs.length === 0) {
          resetBtn();
          return;
      }
      const tab = tabs[0];
      if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:'))) {
          resetBtn();
          resultsContent.innerHTML = `<p style="color:#ef4444">Error: Cannot analyze browser system pages. Please navigate to a standard shopping page.</p>`;
          resultsContainer.classList.remove('hidden');
          return;
      }
      
      chrome.runtime.sendMessage({ action: "start_analysis", tabId: tab.id }, (response) => {
        resetBtn();
        if (chrome.runtime.lastError) {
          resultsContent.innerHTML = `<p style="color:#ef4444">Error: ${chrome.runtime.lastError.message}</p>`;
          resultsContainer.classList.remove('hidden');
          return;
        }
        if (response && response.success) {
          resultsContent.innerHTML = formatMarkdown(response.result);
          resultsContainer.classList.remove('hidden');
        } else {
          resultsContent.innerHTML = `<p style="color:#ef4444">Error: ${response?.error || 'Unknown error occurred.'}</p>`;
          resultsContainer.classList.remove('hidden');
        }
      });
    });
  });

  function resetBtn() {
    analyzeBtn.disabled = false;
    btnText.textContent = "Analyze Current Page";
    loader.classList.add('hidden');
  }

  // Logs logic
  const logsContent = document.getElementById('logs-content');
  const downloadLogsBtn = document.getElementById('download-logs-btn');

  // Listen for log updates
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.agentLogs) {
      renderLogs(changes.agentLogs.newValue || []);
    }
  });

  // Initial load
  chrome.storage.local.get(['agentLogs'], (result) => {
    if (result.agentLogs) {
      renderLogs(result.agentLogs);
    }
  });

  function renderLogs(logs) {
    if (!logs || logs.length === 0) {
      logsContent.innerHTML = '<div class="log-entry system">Agent initialized. Waiting for action...</div>';
      return;
    }
    
    logsContent.innerHTML = logs.map(log => {
      const time = new Date(log.timestamp).toLocaleTimeString();
      let content = typeof log.message === 'string' ? log.message : JSON.stringify(log.message, null, 2);
      
      // Escape HTML
      content = content.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      
      return `
        <div class="log-entry ${log.type}">
          <span class="log-time">[${time}]</span>
          <span>${content}</span>
        </div>
      `;
    }).join('');
    
    // Auto-scroll to bottom
    logsContent.scrollTop = logsContent.scrollHeight;
  }

  downloadLogsBtn.addEventListener('click', () => {
    chrome.storage.local.get(['agentLogs'], (result) => {
      const logs = result.agentLogs || [];
      const textContent = logs.map(l => {
        const time = new Date(l.timestamp).toISOString();
        const msg = typeof l.message === 'object' ? JSON.stringify(l.message) : l.message;
        return `[${time}] [${l.type.toUpperCase()}] ${msg}`;
      }).join('\n');
      
      const blob = new Blob([textContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shopping-copilot-logs-${new Date().getTime()}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  });

  // Simple markdown to HTML formatter for the results
  function formatMarkdown(text) {
    if (!text) return '';
    let html = text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/### (.*)/g, '<h4>$1</h4>')
      .replace(/## (.*)/g, '<h3>$1</h3>')
      .replace(/# (.*)/g, '<h2>$1</h2>')
      .replace(/\n- (.*)/g, '\n<li>$1</li>');
    
    // wrap lists roughly
    html = html.replace(/(<li>.*?<\/li>\n?)+/g, match => `<ul>${match}</ul>`);
    
    // newlines
    html = html.replace(/\n/g, '<br>');
    return `<div class="markdown-content">${html}</div>`;
  }
});
