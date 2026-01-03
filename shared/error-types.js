/**
 * PowerChat - Shared Error Types
 * Defines common error classes and utilities for consistent error handling
 */

// Base Application Error
export class AppError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      details: this.details,
      timestamp: this.timestamp
    };
  }
}

// Network/API Related Errors
export class NetworkError extends AppError {
  constructor(message = 'Network connection failed', details = null) {
    super(message, 'NETWORK_ERROR', details);
  }
}

// Authentication/Authorization Errors
export class AuthError extends AppError {
  constructor(message = 'Authentication failed', details = null) {
    super(message, 'AUTH_ERROR', details);
  }
}

// Data Validation Errors
export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details = null) {
    super(message, 'VALIDATION_ERROR', details);
  }
}

// Extension/Context/Runtime Errors
export class ExtensionError extends AppError {
  constructor(message = 'Extension error occurred', details = null) {
    super(message, 'EXTENSION_ERROR', details);
  }
}

// Rate Limiting Errors
export class RateLimitError extends AppError {
  constructor(message = 'Too many requests', retryAfter = null) {
    super(message, 'RATE_LIMIT_ERROR', { retryAfter });
  }
}

/**
 * Helper to determine error type from raw error object
 */
export function createError(error) {
  if (error instanceof AppError) return error;

  const msg = error.message || 'Unknown error occurred';

  // Network patterns
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('Failed to fetch')) {
    return new NetworkError('Unable to connect to service. Check your internet connection.', { originalError: msg });
  }

  // Auth patterns
  if (msg.includes('401') || msg.includes('unauthorized') || msg.includes('key')) {
    return new AuthError('Invalid API key. Please check your settings.', { originalError: msg });
  }

  // Rate limit patterns
  if (msg.includes('429') || msg.includes('limit')) {
    return new RateLimitError('You are sending requests too quickly. Please wait a moment.', { originalError: msg });
  }

  // Extension context invalidated
  if (msg.includes('Extension context invalidated')) {
    return new ExtensionError('Extension updated. Please refresh the page.', { originalError: msg });
  }

  // Default
  return new AppError(msg, 'UNKNOWN_ERROR', { originalError: error.toString() });
}

/**
 * Format error for user display
 */
export function formatErrorForDisplay(error) {
  const err = createError(error);
  
  const displayMap = {
    NETWORK_ERROR: { icon: '📡', title: 'Connection Issue', color: 'var(--pc-danger)' },
    AUTH_ERROR: { icon: '🔑', title: 'Authentication Failed', color: 'var(--pc-danger)' },
    VALIDATION_ERROR: { icon: '⚠️', title: 'Invalid Input', color: '#f59e0b' },
    RATE_LIMIT_ERROR: { icon: '⏳', title: 'Slow Down', color: '#f59e0b' },
    EXTENSION_ERROR: { icon: '🔄', title: 'Updates Available', color: '#3b82f6' },
    UNKNOWN_ERROR: { icon: '❌', title: 'Error', color: 'var(--pc-danger)' }
  };

  const meta = displayMap[err.code] || displayMap.UNKNOWN_ERROR;

  return {
    title: meta.title,
    message: err.message,
    icon: meta.icon,
    color: meta.color,
    code: err.code,
    details: err.details
  };
}

// Make globally available for non-module scripts (like content scripts)
if (typeof window !== 'undefined') {
  window.PowerChatErrors = {
    AppError,
    NetworkError,
    AuthError,
    ValidationError,
    ExtensionError,
    RateLimitError,
    createError,
    formatErrorForDisplay
  };
}
