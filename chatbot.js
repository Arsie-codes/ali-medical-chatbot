/**
 * Ali Medical Complex — Chatbot Embed Script
 * ============================================
 * This is the SINGLE FILE that clinic owners add to their website.
 *
 * Usage — add this one line anywhere on the page (before </body> is best):
 *
 *   <script src="https://your-domain.com/chatbot.js"></script>
 *
 * That's it. The chatbot will automatically appear on the page.
 *
 * How it works:
 * 1. This script determines its own URL (to find the backend server)
 * 2. It injects the widget CSS into the <head>
 * 3. It injects the widget HTML into the <body>
 * 4. It loads the widget JS to power the chat behavior
 *
 * No modifications to the host website are required.
 */

(function () {
  "use strict";

  // ─────────────────────────────────────────────────────
  // Step 1: Determine the base URL of this script's server
  //
  // When a browser loads <script src="https://example.com/chatbot.js">,
  // we can extract "https://example.com" from the script's own src attribute.
  // This lets the widget communicate with the correct backend automatically,
  // no matter which website it's embedded on.
  // ─────────────────────────────────────────────────────
  function getScriptBaseUrl() {
    // Find THIS script tag in the page
    const scripts = document.querySelectorAll("script[src]");
    let scriptSrc = "";

    for (let i = 0; i < scripts.length; i++) {
      if (scripts[i].src.includes("chatbot.js")) {
        scriptSrc = scripts[i].src;
        break;
      }
    }

    if (!scriptSrc) {
      // Fallback: use current page's origin (for local development)
      return window.location.origin;
    }

    // Extract the origin (protocol + domain + port) from the script URL
    try {
      const url = new URL(scriptSrc);
      return url.origin;
    } catch (e) {
      return window.location.origin;
    }
  }

  const BASE_URL = getScriptBaseUrl();

  // Make the base URL available to widget.js globally
  window.AMC_API_BASE_URL = BASE_URL;

  // ─────────────────────────────────────────────────────
  // Step 2: Inject the Widget CSS
  //
  // We load widget.css from our server and inject it into
  // the host website's <head>. This styles the chatbot widget.
  // The CSS is namespaced to #amc-* to avoid conflicts.
  // ─────────────────────────────────────────────────────
  function injectCSS() {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.type = "text/css";
    link.href = BASE_URL + "/static/widget.css";
    document.head.appendChild(link);
  }

  // ─────────────────────────────────────────────────────
  // Step 3: Inject the Widget HTML
  //
  // The entire chatbot UI is injected into the host website's <body>.
  // This includes the floating button and the chat panel.
  // ─────────────────────────────────────────────────────
  function injectHTML() {
    const widgetHTML = `
      <!-- ═══════════════════════════════════════════════
           Ali Medical Complex — Chatbot Widget
           Injected by chatbot.js — do not modify manually
           ═══════════════════════════════════════════════ -->

      <!-- Floating Toggle Button -->
      <button id="amc-chatbot-toggle" aria-label="Chat with Ali Medical Complex" title="Chat with us">
        <!-- Notification badge (shown after a delay) -->
        <span id="amc-notification-badge" aria-hidden="true">1</span>

        <!-- Chat icon (shown when widget is closed) -->
        <svg class="amc-icon-chat" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>

        <!-- Close (X) icon (shown when widget is open) -->
        <svg class="amc-icon-close" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>

      <!-- Main Chat Widget Panel -->
      <div id="amc-chatbot-container" role="dialog" aria-label="Ali Medical Complex Chat" aria-modal="false">

        <!-- Header -->
        <div id="amc-chat-header">
          <!-- Clinic avatar / logo placeholder -->
          <div id="amc-header-avatar" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
          </div>

          <!-- Clinic name and status -->
          <div id="amc-header-info">
            <div id="amc-header-name">Ali Medical Complex</div>
            <div id="amc-header-status">
              <span class="amc-status-dot" aria-hidden="true"></span>
              <span>Virtual Assistant • Online</span>
            </div>
          </div>

          <!-- Close button -->
          <button id="amc-close-btn" aria-label="Close chat">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <!-- Messages Area -->
        <div id="amc-messages" role="log" aria-live="polite" aria-label="Chat messages"></div>

        <!-- Quick Reply Chips (shown at start) -->
        <div id="amc-quick-replies" aria-label="Quick reply suggestions"></div>

        <!-- Input Area -->
        <div id="amc-input-area">
          <textarea
            id="amc-input"
            placeholder="Type your question..."
            rows="1"
            maxlength="1000"
            aria-label="Type a message"
          ></textarea>
          <button id="amc-send-btn" aria-label="Send message">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="22" y1="2" x2="11" y2="13"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2"/>
            </svg>
          </button>
        </div>

        <!-- Footer -->
        <div id="amc-footer">
          Powered by <strong>Ali Medical Complex</strong> AI Assistant
        </div>

      </div>
      <!-- End of Ali Medical Complex Chatbot Widget -->
    `;

    // Inject into the end of <body>
    const container = document.createElement("div");
    container.innerHTML = widgetHTML;
    document.body.appendChild(container);
  }

  // ─────────────────────────────────────────────────────
  // Step 4: Load the Widget JavaScript
  //
  // We load widget.js from our server, which powers all the
  // chatbot behavior (opening, closing, sending messages, etc.)
  // ─────────────────────────────────────────────────────
  function injectJS() {
    const script = document.createElement("script");
    script.src = BASE_URL + "/static/widget.js";
    script.defer = true;
    script.onerror = function () {
      console.error("[AMC Chatbot] Failed to load widget.js from:", script.src);
    };
    document.body.appendChild(script);
  }

  // ─────────────────────────────────────────────────────
  // Initialization — run when DOM is ready
  // ─────────────────────────────────────────────────────
  function init() {
    // Don't initialize twice if script is loaded multiple times
    if (document.getElementById("amc-chatbot-toggle")) {
      return;
    }

    injectCSS();
    injectHTML();
    injectJS();
  }

  // Wait for DOM to be ready before injecting
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    // DOM is already ready
    init();
  }

})(); // End of IIFE
