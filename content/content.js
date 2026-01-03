/**
 * PowerChat - Content Script
 * Handles UI injection, user interaction, and communication with background script
 */

(function() {
  'use strict';
  
  
  // Prevent multiple injections
  if (window.powerChatInitialized) return;
  window.powerChatInitialized = true;
  
  const { AppError, formatErrorForDisplay } = window.PowerChatErrors || {};
  
  // State
  let isOpen = false;
  let isLoading = false;
  let messages = [];
  
  // Icons
  const ICONS = {
    // Elegant Question Mark
    question: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
    close: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
    send: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>`,
    // Sparkles for Welcome (Premium Multi-star)
    sparkles: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2L14.39 9.61L22 12L14.39 14.39L12 22L9.61 14.39L2 12L9.61 9.61L12 2Z" opacity="0.9"></path><path d="M5 2L5.8 4.2L8 5L5.8 5.8L5 8L4.2 5.8L2 5L4.2 4.2L5 2Z" opacity="0.6"></path><path d="M19 18L19.8 20.2L22 21L19.8 21.8L19 24L18.2 21.8L16 21L18.2 20.2L19 18Z" opacity="0.6"></path></svg>`,
    // Settings Gear
    settings: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.47a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`
  };
  
  /**
   * Create and inject the PowerChat UI
   */
  function createUI() {
    const container = document.createElement('div');
    container.id = 'powerchat-container';
    
    // Toggle Button
    const toggle = document.createElement('button');
    toggle.id = 'powerchat-toggle';
    toggle.innerHTML = ICONS.question;
    toggle.setAttribute('aria-label', 'Open PowerChat');
    
    // Drag Logic (for Container)
    let isDragging = false;
    let hasMoved = false;
    let dragStartX, dragStartY;
    let initialLeft, initialTop;
    
    // Toggle mouse listeners applied to Toggle Button, but move Container
    toggle.addEventListener('mousedown', (e) => {
      isDragging = true;
      hasMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      
      const rect = container.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;
      
      e.preventDefault();
      
      toggle.style.cursor = 'grabbing';
      container.style.transition = 'none'; // Disable transition on container
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        hasMoved = true;
      }
      
      const newLeft = initialLeft + dx;
      const newTop = initialTop + dy;
      
      // Boundary checks
      const maxLeft = window.innerWidth - container.offsetWidth;
      const maxTop = window.innerHeight - container.offsetHeight;
      
      container.style.left = `${Math.min(Math.max(0, newLeft), maxLeft)}px`;
      container.style.top = `${Math.min(Math.max(0, newTop), maxTop)}px`;
      container.style.bottom = 'auto';
      container.style.right = 'auto';
    });

    window.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;
      toggle.style.cursor = 'pointer';
      container.style.transition = ''; 
      
      // Save position
      if (hasMoved) {
        const pos = {
          left: container.style.left,
          top: container.style.top
        };
        localStorage.setItem('pc_pos', JSON.stringify(pos));
      }
    });

    // Restore position
    const savedPos = localStorage.getItem('pc_pos');
    if (savedPos) {
      const { left, top } = JSON.parse(savedPos);
      container.style.left = left;
      container.style.top = top;
      container.style.bottom = 'auto'; // Disable default
      container.style.right = 'auto'; 
    }

    // Toggle click handler (skip if dragged)
    toggle.addEventListener('click', (e) => {
      if (!hasMoved) {
        togglePanel();
      }
    });
    
    // Main Panel
    const panel = document.createElement('div');
    panel.id = 'powerchat-panel';
    panel.innerHTML = `
      <div class="pc-header">
        <div class="pc-title">
          PowerChat
        </div>
        <div class="pc-header-actions" style="display: flex; gap: 4px;">
          <button class="pc-icon-btn" id="pc-settings-btn" aria-label="Settings">
            ${ICONS.settings}
          </button>
          <button class="pc-icon-btn" id="pc-close-btn" aria-label="Close">
            ${ICONS.close}
          </button>
        </div>
      </div>
      
      <div id="powerchat-messages">
        <div class="pc-welcome">
          <div class="pc-welcome-icon">${ICONS.sparkles}</div>
          <h3>How can I help you?</h3>
          <p>I can read this page and answer your questions.</p>
        </div>
      </div>
      
      <div class="pc-footer">
        <div class="pc-input-container">
          <textarea id="powerchat-input" placeholder="Ask a question..." rows="1"></textarea>
          <button id="powerchat-send" aria-label="Send message" disabled>
            ${ICONS.send}
          </button>
        </div>
      </div>
      
      <div class="pc-resize-handle"></div>
    `;
    
    container.appendChild(panel);
    container.appendChild(toggle);
    document.body.appendChild(container);
    
    // Bind Events
    document.getElementById('pc-close-btn').addEventListener('click', togglePanel);
    
    document.getElementById('pc-settings-btn').addEventListener('click', () => {
      sendToBackground({ type: 'OPEN_OPTIONS' });
    });
    
    const sendBtn = document.getElementById('powerchat-send');
    sendBtn.addEventListener('click', sendMessage);
    
    const input = document.getElementById('powerchat-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Resize Logic
    const resizeHandle = panel.querySelector('.pc-resize-handle');
    let isResizing = false;
    let resizeStartX, resizeStartY;
    let startWidth, startHeight, startLeft, startTop;

    resizeHandle.addEventListener('mousedown', (e) => {
      isResizing = true;
      e.stopPropagation(); // Prevent drag
      e.preventDefault();
      
      resizeStartX = e.clientX;
      resizeStartY = e.clientY;
      startWidth = panel.offsetWidth;
      startHeight = panel.offsetHeight;
      
      // If anchored Top-Left (dragged)
      const rect = container.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      
      document.body.style.cursor = 'nwse-resize';
      panel.style.transition = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      
      const dx = e.clientX - resizeStartX;
      const dy = e.clientY - resizeStartY;
      
      // Check Anchor Mode (via toggle move detection)
      // We stored this in localStorage or check style prop
      const isCustomPos = container.style.left !== '';
      
      let newWidth, newHeight;
      
      if (isCustomPos) {
        // Anchored Top-Left (container moves right/down, size shrinks)
        // Dragging handle (Top-Left corner of PANEL)
        // Actually, the handle is at 0,0 of Panel.
        // Panel is absolute bottom:0, right:0 of Container.
        // Container is fixed at left, top.
        // This is tricky. Let's simplify: Standard Top-Left Resize behavior
        // Increasing X (moving right) -> Width decreases.
        // Increasing Y (moving down) -> Height decreases.
        // BUT we also need to move the container to keep bottom-right fixed?
        // No, if I resize top-left corner, bottom-right should stay put.
        // Container pos (left/top) defines Top-Left of Wrapper. 
        // Panel is inside.
        // If I move top-left handle right:
        // Container Left should Increase (move right).
        // Panel Width should Decrease.
        
        newWidth = Math.max(300, startWidth - dx);
        newHeight = Math.max(400, startHeight - dy);
        
        // Only update position if dimensions changed (above min)
        if (newWidth !== 300) {
           container.style.left = `${startLeft + dx}px`;
        }
        if (newHeight !== 400) {
           container.style.top = `${startTop + dy}px`;
        }
      } else {
        // Default (Anchored Bottom-Right)
        // Dragging Left (negative dx) -> Width Increases
        // Dragging Up (negative dy) -> Height Increases
        newWidth = Math.max(300, startWidth - dx);
        newHeight = Math.max(400, startHeight - dy);
      }
      
      panel.style.width = `${newWidth}px`;
      panel.style.height = `${newHeight}px`;
    });

    window.addEventListener('mouseup', () => {
      if (!isResizing) return;
      isResizing = false;
      document.body.style.cursor = '';
      panel.style.transition = '';
      
      // Save dimensions? Optional.
    });
    
    // Auto-resize & Button State
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 150) + 'px';
      
      // Toggle send button
      if (input.value.trim().length > 0) {
        sendBtn.removeAttribute('disabled');
      } else {
        sendBtn.setAttribute('disabled', 'true');
      }
    });
    
    // Check API Key
    checkApiKey();
  }
  
  /**
   * Toggle chat panel
   */
  function togglePanel() {
    isOpen = !isOpen;
    const panel = document.getElementById('powerchat-panel');
    const toggle = document.getElementById('powerchat-toggle');
    
    if (isOpen) {
      panel.classList.add('open');
      toggle.classList.add('hidden');
      setTimeout(() => document.getElementById('powerchat-input').focus(), 100);
    } else {
      panel.classList.remove('open');
      toggle.classList.remove('hidden');
    }
  }
  
  /**
   * Check if API key is configured
   */
  /**
   * Check if API key is configured
   */
  async function checkApiKey() {
    try {
      const response = await sendToBackground({ type: 'CHECK_API_KEY' });
      if (!response || !response.hasApiKey) {
        showSystemMessage('Please configure your API key in settings to start chatting.');
      }
    } catch (error) {
      console.error('PowerChat: Error checking API key', error);
      // Silent fail for check, will catch on send
    }
  }
  
  /**
   * Send message to AI
   */
  async function sendMessage() {
    const input = document.getElementById('powerchat-input');
    if (!input) return;
    
    const question = input.value.trim();
    
    if (!question || isLoading) return;
    
    // Reset UI
    input.value = '';
    input.style.height = 'auto';
    const sendBtn = document.getElementById('powerchat-send');
    if (sendBtn) sendBtn.setAttribute('disabled', 'true');
    
    // Remove welcome
    const welcome = document.querySelector('.pc-welcome');
    if (welcome) welcome.remove();
    
    // Add user message
    addMessage(question, 'user');
    
    // Loading state
    isLoading = true;
    showTypingIndicator();
    
    try {
      // Validate extractor
      if (!window.PowerChatExtractor) {
        throw new Error('Page content extractor not initialized');
      }

      const pageContent = window.PowerChatExtractor.formatForPrompt();
      
      const response = await sendToBackground({
        type: 'ASK_QUESTION',
        question: question,
        pageContent: pageContent,
        conversationHistory: messages.slice(-10)
      });
      
      hideTypingIndicator();
      
      if (response && response.success) {
        addMessage(response.answer, 'ai');
      } else {
        // Handle structured error
        if (response.errorDetails) {
          const displayError = formatErrorForDisplay(response.errorDetails);
          showErrorToast(displayError);
          // Also show in chat for persistence
          addMessage(`**Error:** ${displayError.message}`, 'error');
        } else {
          const msg = response?.error || 'Failed to get response.';
          addMessage(msg, 'error');
        }
      }
    } catch (error) {
      hideTypingIndicator();
      
      console.error('PowerChat Error:', error);
      
      // Handle connection errors (extension reloaded/updated)
      if (error.message.includes('Extension context invalidated')) {
        showErrorToast({
          title: 'Extension Updated',
          message: 'Please refresh the page to reconnect.',
          icon: '🔄',
          color: '#3b82f6'
        });
        addMessage('_Connection lost. Please refresh the page._', 'error');
      } else {
        addMessage('An unexpected error occurred. Please try again.', 'error');
      }
    } finally {
      isLoading = false;
      // Re-focus input after sending
      if (input) setTimeout(() => input.focus(), 10);
    }
  }
  
  /**
   * Add message to UI
   */
  function addMessage(text, type) {
    const container = document.getElementById('powerchat-messages');
    const msgDiv = document.createElement('div');
    msgDiv.className = `pc-message ${type}`;
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'pc-message-content';
    
    if (type === 'ai') {
      contentDiv.innerHTML = formatMessage(text);
    } else {
      contentDiv.textContent = text;
    }
    
    msgDiv.appendChild(contentDiv);
    container.appendChild(msgDiv);
    
    messages.push({ role: type === 'user' ? 'user' : 'assistant', content: text });
    
    requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
    });
  }

  function showSystemMessage(text) {
     const container = document.getElementById('powerchat-messages');
     if (!container) return;
     
     const msgDiv = document.createElement('div');
     msgDiv.className = 'pc-system-message'; 
     
     msgDiv.innerHTML = `
        <span style="margin-right: 6px">⚙️</span>
        <span>${text}</span>
        <button id="pc-open-settings">Open Settings</button>
     `;
     
     container.appendChild(msgDiv);
     
     const settingsBtn = msgDiv.querySelector('#pc-open-settings');
     if (settingsBtn) {
       settingsBtn.addEventListener('click', () => {
          sendToBackground({ type: 'OPEN_OPTIONS' }).catch(console.error);
       });
     }
  }

  /**
   * Show Toast Error
   */
  function showErrorToast({ title, message, icon, color }) {
    const container = document.getElementById('powerchat-container');
    if (!container) return;
    
    // Remove existing toasts
    const existing = container.querySelectorAll('.pc-error-toast');
    existing.forEach(e => e.remove());
    
    const toast = document.createElement('div');
    toast.className = 'pc-error-toast';
    toast.style.borderLeftColor = color || 'var(--pc-danger)';
    
    toast.innerHTML = `
      <div class="pc-toast-icon">${icon || '⚠️'}</div>
      <div class="pc-toast-content">
        <div class="pc-toast-title" style="color: ${color}">${title}</div>
        <div class="pc-toast-msg">${message}</div>
      </div>
      <button class="pc-toast-close">×</button>
    `;
    
    // Insert before panel
    const panel = document.getElementById('powerchat-panel');
    container.insertBefore(toast, panel);
    
    // Animate in
    requestAnimationFrame(() => toast.classList.add('visible'));
    
    // Close handler
    toast.querySelector('.pc-toast-close').addEventListener('click', () => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 300);
    });
    
    // Auto dismiss
    setTimeout(() => {
      if (toast.isConnected) {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 300);
      }
    }, 5000);
  }
  
  /**
   * Basic Markdown Formatter
   */
  function formatMessage(text) {
    let formatted = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    
    // **bold**
    formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // `code`
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // Newlines
    formatted = formatted.replace(/\n/g, '<br>');
    
    return formatted;
  }
  
  /**
   * Typing Indicator
   */
  function showTypingIndicator() {
    const container = document.getElementById('powerchat-messages');
    const typing = document.createElement('div');
    typing.id = 'pc-typing';
    typing.className = 'pc-message ai typing';
    typing.innerHTML = `
      <div class="pc-typing-dots">
        <span></span><span></span><span></span>
      </div>
    `;
    container.appendChild(typing);
    container.scrollTop = container.scrollHeight;
  }
  
  function hideTypingIndicator() {
    const typing = document.getElementById('pc-typing');
    if (typing) typing.remove();
  }
  
  /**
   * Communication w/ Background
   */
  function sendToBackground(message) {
    return new Promise((resolve, reject) => {
      const browserAPI = typeof browser !== 'undefined' ? browser : chrome;
      browserAPI.runtime.sendMessage(message, (response) => {
        if (browserAPI.runtime.lastError) {
          reject(browserAPI.runtime.lastError);
        } else {
          resolve(response);
        }
      });
    });
  }
  
  // Init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createUI);
  } else {
    createUI();
  }
})();
