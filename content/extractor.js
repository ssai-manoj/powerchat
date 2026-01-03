/**
 * PowerChat - Page Content Extractor
 * Extracts meaningful content from web pages for AI context
 */

const PowerChatExtractor = {
  MAX_CONTENT_LENGTH: 8000, // Limit to avoid token overflow
  
  /**
   * Extract all relevant content from the current page
   * @returns {Object} Extracted page content
   */
  extract() {
    try {
      const content = {
        url: window.location.href,
        title: this.getTitle(),
        description: this.getMetaDescription(),
        headings: this.getHeadings(),
        mainContent: this.getMainContent(),
        selectedText: this.getSelectedText(),
      };
      
      return content;
    } catch (error) {
      console.warn('PowerChat Extractor Error:', error);
      // Fallback to basic info
      return {
        url: window.location.href,
        title: document.title || 'Untitled',
        mainContent: document.body.innerText || '',
        headings: [],
        error: error.message
      };
    }
  },
  
  /**
   * Get page title
   */
  getTitle() {
    return document.title || '';
  },
  
  /**
   * Get meta description
   */
  getMetaDescription() {
    const meta = document.querySelector('meta[name="description"]');
    return meta ? meta.getAttribute('content') || '' : '';
  },
  
  /**
   * Get all headings in hierarchical order
   */
  getHeadings() {
    const headings = [];
    const headingElements = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    
    headingElements.forEach(heading => {
      const text = heading.textContent.trim();
      if (text && text.length > 0 && text.length < 200) {
        headings.push({
          level: parseInt(heading.tagName[1] || '1'),
          text: text
        });
      }
    });
    
    return headings.slice(0, 30); // Limit headings
  },
  
  /**
   * Get main content text from the page
   */
  getMainContent() {
    // Try to find main content areas
    const mainSelectors = [
      'main',
      'article',
      '[role="main"]',
      '.main-content',
      '.content',
      '.post-content',
      '.article-content',
      '.entry-content',
      '#content',
      '#main'
    ];
    
    let mainElement = null;
    
    for (const selector of mainSelectors) {
      mainElement = document.querySelector(selector);
      if (mainElement) break;
    }
    
    // Fallback to body
    if (!mainElement) {
      mainElement = document.body;
    }
    
    return this.extractTextFromElement(mainElement);
  },
  
  /**
   * Extract clean text from an element
   */
  extractTextFromElement(element) {
    if (!element) return '';
    
    // Clone to avoid modifying the original
    let clone;
    try {
      clone = element.cloneNode(true);
    } catch (e) {
      console.warn('PowerChat: Failed to clone node', e);
      // Fallback: create a dummy container with innerHTML
      clone = document.createElement('div');
      clone.innerHTML = element.innerHTML;
    }
    
    // Remove unwanted elements
    const unwantedSelectors = [
      'script', 'style', 'noscript', 'iframe', 'svg',
      'nav', 'header', 'footer', 'aside',
      '.nav', '.navigation', '.menu', '.sidebar',
      '.advertisement', '.ad', '.ads', '.advert',
      '.cookie', '.popup', '.modal',
      '.comments', '.comment-section',
      '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
      '[aria-hidden="true"]'
    ];
    
    unwantedSelectors.forEach(selector => {
      clone.querySelectorAll(selector).forEach(el => el.remove());
    });
    
    // Get text content
    let text = '';
    const textElements = clone.querySelectorAll('p, li, td, th, blockquote, pre, code');
    
    if (textElements.length > 0) {
      textElements.forEach(el => {
        const content = el.textContent.trim();
        if (content && content.length > 20) {
          text += content + '\n\n';
        }
      });
    }
    
    // Fallback to innerText if no paragraphs found
    if (!text || text.length < 100) {
      text = clone.innerText || clone.textContent || '';
    }
    
    // Clean up whitespace
    text = text
      .replace(/\s+/g, ' ')
      .replace(/\n\s*\n/g, '\n\n')
      .trim();
    
    // Truncate if too long
    if (text.length > this.MAX_CONTENT_LENGTH) {
      text = text.substring(0, this.MAX_CONTENT_LENGTH) + '...';
    }
    
    return text;
  },
  
  /**
   * Get currently selected text on the page
   */
  getSelectedText() {
    try {
      const selection = window.getSelection();
      if (selection && selection.toString().trim()) {
        return selection.toString().trim();
      }
    } catch (e) {
      // Security restrictions can block selection access on cross-origin frames
      console.debug('PowerChat: Selection access restricted', e);
    }
    return '';
  },
  
  /**
   * Format extracted content for AI prompt
   */
  formatForPrompt() {
    const content = this.extract();
    let formatted = '';
    
    formatted += `**Page URL:** ${content.url}\n`;
    formatted += `**Page Title:** ${content.title}\n`;
    
    if (content.description) {
      formatted += `**Description:** ${content.description}\n`;
    }
    
    if (content.headings.length > 0) {
      formatted += '\n**Page Structure:**\n';
      content.headings.forEach(h => {
        formatted += `${'#'.repeat(h.level)} ${h.text}\n`;
      });
    }
    
    if (content.selectedText) {
      formatted += `\n**Selected Text:**\n${content.selectedText}\n`;
    }
    
    formatted += `\n**Page Content:**\n${content.mainContent}`;
    
    return formatted;
  }
};

// Export for use in content script
window.PowerChatExtractor = PowerChatExtractor;
