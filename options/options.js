/**
 * PowerChat - Options Page Script
 */

import { AppError, createError, formatErrorForDisplay } from '../shared/error-types.js';

// Use browser API (Firefox) or chrome API
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

// DOM Elements
const providerSelect = document.getElementById('provider');
const apiKeyInput = document.getElementById('apiKey');
const toggleKeyBtn = document.getElementById('toggleKey');
const modelSelect = document.getElementById('model');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');
const apiKeyHint = document.getElementById('apiKeyHint');
const fetchModelsBtn = document.getElementById('fetchModelsBtn');
const modelListEl = document.getElementById('modelList');

// Models data
let modelsData = {};

// API key hints
const API_KEY_HINTS = {
  openai: 'Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank">OpenAI Dashboard</a>',
  gemini: 'Get your API key from <a href="https://aistudio.google.com/app/apikey" target="_blank">Google AI Studio</a>'
};

/**
 * Load settings on page load
 */
async function loadSettings() {
  const response = await sendMessage({ type: 'GET_SETTINGS' });
  
  if (response && response.settings) {
    const { provider, apiKey, model } = response.settings;
    modelsData = response.models || {};
    
    providerSelect.value = provider || 'openai';
    apiKeyInput.value = apiKey || '';
    
    updateModelOptions(provider || 'openai');
    modelSelect.value = model || 'gpt-4o-mini';
    
    updateApiKeyHint(provider || 'openai');
    updateFetchButtonVisibility(provider || 'openai');
  }
}

/**
 * Update model dropdown based on provider
 */
function updateModelOptions(provider) {
  modelSelect.innerHTML = '';
  
  const models = modelsData[provider] || {};
  
  for (const [key, config] of Object.entries(models)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = config.name;
    modelSelect.appendChild(option);
  }
}

/**
 * Update API key hint based on provider
 */
function updateApiKeyHint(provider) {
  apiKeyHint.innerHTML = API_KEY_HINTS[provider] || '';
}

/**
 * Show/hide fetch models button based on provider
 */
function updateFetchButtonVisibility(provider) {
  if (provider === 'gemini') {
    fetchModelsBtn.style.display = 'block';
  } else {
    fetchModelsBtn.style.display = 'none';
    modelListEl.style.display = 'none';
  }
}

/**
 * Fetch available Gemini models from API
 */
async function fetchGeminiModels() {
  const apiKey = apiKeyInput.value.trim();
  
  if (!apiKey) {
    showStatus('Please enter your API key first', 'error');
    return;
  }
  
  fetchModelsBtn.disabled = true;
  fetchModelsBtn.textContent = 'Fetching...';
  
  try {
    const response = await sendMessage({ type: 'LIST_GEMINI_MODELS', apiKey });
    
    if (response && response.success) {
      displayModelList(response.models);
    } else {
      const errorMsg = response?.error || 'Failed to fetch models';
      showStatus(errorMsg, 'error');
      // Show more details in console
      if (response?.details) {
        console.error('PowerChat Model Fetch Error:', response.details);
      }
    }
  } catch (error) {
    showStatus('Network error occurred', 'error');
    console.error(error);
  } finally {
    fetchModelsBtn.disabled = false;
    fetchModelsBtn.textContent = 'Refresh';
  }
}

/**
 * Display list of available models
 */
function displayModelList(models) {
  modelListEl.innerHTML = '';
  modelListEl.style.display = 'block';
  
  if (models.length === 0) {
    modelListEl.innerHTML = '<p style="color: var(--text-muted); padding: 8px;">No models found</p>';
    return;
  }
  
  // Add header
  const header = document.createElement('div');
  header.style.marginBottom = '8px';
  header.style.color = '#22c55e';
  header.style.fontSize = '13px';
  header.style.padding = '0 8px';
  header.innerHTML = `✓ Found ${models.length} models`;
  modelListEl.appendChild(header);
  
  models.forEach(model => {
    const item = document.createElement('div');
    item.className = 'model-list-item';
    item.innerHTML = `<strong>${model.id}</strong><span>${model.name}</span>`;
    item.addEventListener('click', () => {
      // Check if model exists in dropdown, if not add it
      let option = modelSelect.querySelector(`option[value="${model.id}"]`);
      if (!option) {
        option = document.createElement('option');
        option.value = model.id;
        option.textContent = model.name;
        modelSelect.appendChild(option);
      }
      modelSelect.value = model.id;
      showStatus(`Selected: ${model.id}`, 'success');
    });
    modelListEl.appendChild(item);
  });
}

/**
 * Toggle API key visibility
 */
function toggleKeyVisibility() {
  const isPassword = apiKeyInput.type === 'password';
  apiKeyInput.type = isPassword ? 'text' : 'password';
  
  // Update icon
  const iconSvg = toggleKeyBtn.querySelector('svg');
  if (isPassword) {
    // Show "Eye Off" icon
    iconSvg.innerHTML = `
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
      <line x1="2" x2="22" y1="2" y2="22"/>
    `;
  } else {
    // Show "Eye" icon
    iconSvg.innerHTML = `
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
      <circle cx="12" cy="12" r="3"/>
    `;
  }
}

/**
 * Save settings
 */
async function saveSettings() {
  const settings = {
    provider: providerSelect.value,
    apiKey: apiKeyInput.value.trim(),
    model: modelSelect.value
  };
  
  // Validation
  if (!settings.apiKey) {
    showStatus('Please enter an API key', 'error');
    apiKeyInput.classList.add('error');
    apiKeyInput.focus();
    return;
  }
  
  if (settings.apiKey.length < 10) {
    showStatus('API key seems too short', 'error');
    apiKeyInput.classList.add('error');
    return;
  }
  
  // Clear error states
  apiKeyInput.classList.remove('error');
  
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';
  
  try {
    const response = await sendMessage({ type: 'SAVE_SETTINGS', settings });
    
    if (response && response.success) {
      showStatus('Settings saved successfully', 'success');
    } else {
      showStatus(response?.error || 'Failed to save settings', 'error');
    }
  } catch (error) {
    showStatus('Error saving settings', 'error');
    console.error(error);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Configuration';
  }
}

/**
 * Show status message
 */
function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = 'status visible ' + type;
  
  // Shake animation for errors is handled by CSS on inputs, 
  // but we can add visual emphasis to the status text too if needed.
  
  if (window.statusTimeout) clearTimeout(window.statusTimeout);
  
  window.statusTimeout = setTimeout(() => {
    statusEl.className = 'status';
  }, 4000);
}

/**
 * Send message to background script
 */
function sendMessage(message) {
  return new Promise((resolve) => {
    try {
      browserAPI.runtime.sendMessage(message, (response) => {
        if (browserAPI.runtime.lastError) {
          console.error('Runtime message error:', browserAPI.runtime.lastError);
          resolve({ success: false, error: 'Extension connection failed. Please refresh.' });
        } else {
          resolve(response);
        }
      });
    } catch (e) {
      console.error('SendMessage sync error:', e);
      resolve({ success: false, error: e.message });
    }
  });
}

// Event Listeners
providerSelect.addEventListener('change', (e) => {
  updateModelOptions(e.target.value);
  updateApiKeyHint(e.target.value);
  updateFetchButtonVisibility(e.target.value);
  modelListEl.style.display = 'none';
});

toggleKeyBtn.addEventListener('click', toggleKeyVisibility);
saveBtn.addEventListener('click', saveSettings);
fetchModelsBtn.addEventListener('click', fetchGeminiModels);

// Load settings on page load
loadSettings();
