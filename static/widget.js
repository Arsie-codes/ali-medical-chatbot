/**
 * Ali Medical Complex — Chatbot Widget Logic
 * ============================================
 * Handles all chatbot UI behavior:
 * - Opening/closing the widget
 * - Sending messages to the Flask backend
 * - Rendering bot and user messages
 * - Typing indicator
 * - Conversation history management
 * - Quick reply chips
 * - Auto-scroll
 * - Error handling
 *
 * This file is loaded by chatbot.js after it injects the widget HTML.
 */

(function () {
  "use strict";

  // ─────────────────────────────────────────────────────
  // Configuration
  // The API_BASE_URL is set by chatbot.js before this file loads.
  // Fallback to same-origin if not set.
  // ─────────────────────────────────────────────────────
  const API_BASE_URL = window.AMC_API_BASE_URL || "";
  const CHAT_ENDPOINT = API_BASE_URL + "/api/chat";

  // ─────────────────────────────────────────────────────
  // State
  // ─────────────────────────────────────────────────────
  let isOpen = false;           // Is the widget currently open?
  let isTyping = false;         // Is the bot currently "typing"?
  let conversationHistory = []; // Array of {role, content} for multi-turn GPT context
  let hasGreeted = false;       // Has the welcome message been shown?
  let messageCount = 0;         // Total messages sent (for analytics if needed)

  // ─────────────────────────────────────────────────────
  // DOM References — grabbed after HTML is injected
  // ─────────────────────────────────────────────────────
  const toggleBtn        = document.getElementById("amc-chatbot-toggle");
  const container        = document.getElementById("amc-chatbot-container");
  const messagesEl       = document.getElementById("amc-messages");
  const inputEl          = document.getElementById("amc-input");
  const sendBtn          = document.getElementById("amc-send-btn");
  const closeBtn         = document.getElementById("amc-close-btn");
  const quickRepliesEl   = document.getElementById("amc-quick-replies");
  const notifBadge       = document.getElementById("amc-notification-badge");

  // ─────────────────────────────────────────────────────
  // Quick Reply Suggestions
  // These appear as chips for common patient questions
  // ─────────────────────────────────────────────────────
  const QUICK_REPLIES = [
    "What are your opening hours?",
    "How do I book an appointment?",
    "Do you accept insurance?",
    "Where are you located?",
    "Emergency services?",
  ];

  // ─────────────────────────────────────────────────────
  // Utility Functions
  // ─────────────────────────────────────────────────────

  /**
   * Returns current time as a short string like "2:34 PM"
   */
  function getTimeString() {
    const now = new Date();
    return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  /**
   * Escapes HTML to prevent XSS when rendering user input in bubbles.
   * Always escape user-provided content before injecting into DOM.
   */
  function escapeHtml(text) {
    const div = document.createElement("div");
    div.appendChild(document.createTextNode(text));
    return div.innerHTML;
  }

  /**
   * Converts plain text with newlines to HTML paragraphs.
   * Also preserves line breaks within bot responses.
   */
  function formatBotMessage(text) {
    // Escape HTML first
    let escaped = escapeHtml(text);
    // Convert newlines to <br> tags
    escaped = escaped.replace(/\n/g, "<br>");
    return escaped;
  }

  /**
   * Scrolls the messages area to the bottom smoothly.
   * Called after each new message is added.
   */
  function scrollToBottom() {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  // ─────────────────────────────────────────────────────
  // Widget Open / Close
  // ─────────────────────────────────────────────────────

  /**
   * Opens the chat widget and shows the welcome message on first open.
   */
  function openWidget() {
    isOpen = true;
    container.classList.add("amc-open");
    toggleBtn.classList.add("amc-open");

    // Hide notification badge when opening
    notifBadge.classList.remove("amc-visible");

    // Focus the input field for immediate typing
    setTimeout(() => inputEl.focus(), 300);

    // Show the welcome greeting only the first time
    if (!hasGreeted) {
      showWelcomeMessage();
      renderQuickReplies();
      hasGreeted = true;
    }
  }

  /**
   * Closes the chat widget.
   */
  function closeWidget() {
    isOpen = false;
    container.classList.remove("amc-open");
    toggleBtn.classList.remove("amc-open");
  }

  /**
   * Toggles the widget open/closed.
   */
  function toggleWidget() {
    if (isOpen) {
      closeWidget();
    } else {
      openWidget();
    }
  }

  // ─────────────────────────────────────────────────────
  // Welcome Message
  // ─────────────────────────────────────────────────────

  /**
   * Shows the initial greeting card when the widget first opens.
   */
  function showWelcomeMessage() {
    const welcomeCard = document.createElement("div");
    welcomeCard.className = "amc-welcome-card";
    welcomeCard.innerHTML = `
      <h4>Welcome to Ali Medical Complex</h4>
      <p>Hello! I'm your virtual assistant. I can help you with appointments, clinic hours, services, and more. How can I assist you today?</p>
    `;
    messagesEl.appendChild(welcomeCard);

    // Also add the greeting as a bot message in history context
    // (but not in the GPT history — it's just a UI welcome)
    scrollToBottom();
  }

  // ─────────────────────────────────────────────────────
  // Quick Reply Chips
  // ─────────────────────────────────────────────────────

  /**
   * Renders quick reply suggestion buttons below the messages area.
   */
  function renderQuickReplies() {
    quickRepliesEl.innerHTML = "";
    QUICK_REPLIES.forEach((text) => {
      const chip = document.createElement("button");
      chip.className = "amc-quick-reply";
      chip.textContent = text;
      chip.addEventListener("click", () => {
        // Send the quick reply as if the user typed it
        sendMessage(text);
        // Hide quick replies after one is selected
        quickRepliesEl.innerHTML = "";
      });
      quickRepliesEl.appendChild(chip);
    });
  }

  // ─────────────────────────────────────────────────────
  // Message Rendering
  // ─────────────────────────────────────────────────────

  /**
   * Adds a message bubble to the chat UI.
   *
   * @param {string} text    - The message content
   * @param {string} role    - "user" or "bot"
   * @param {boolean} isError - Render as error bubble if true
   */
  function addMessage(text, role, isError = false) {
    const wrapper = document.createElement("div");
    wrapper.className = `amc-message amc-${role}`;

    const time = getTimeString();

    if (role === "bot") {
      // Bot message layout: avatar + bubble + timestamp
      wrapper.innerHTML = `
        <div class="amc-msg-avatar">A</div>
        <div>
          <div class="amc-bubble ${isError ? "amc-error-bubble" : ""}">
            ${formatBotMessage(text)}
          </div>
          <div class="amc-timestamp">${time}</div>
        </div>
      `;
    } else {
      // User message layout: bubble + timestamp (right-aligned)
      wrapper.innerHTML = `
        <div>
          <div class="amc-bubble">${escapeHtml(text)}</div>
          <div class="amc-timestamp">${time}</div>
        </div>
      `;
    }

    messagesEl.appendChild(wrapper);
    scrollToBottom();
  }

  // ─────────────────────────────────────────────────────
  // Typing Indicator
  // ─────────────────────────────────────────────────────

  /**
   * Shows the "bot is typing" animation (three bouncing dots).
   */
  function showTypingIndicator() {
    if (isTyping) return; // Don't show twice
    isTyping = true;

    const indicator = document.createElement("div");
    indicator.id = "amc-typing-indicator";
    indicator.className = "amc-message amc-bot";
    indicator.innerHTML = `
      <div class="amc-msg-avatar">A</div>
      <div class="amc-typing-bubble">
        <div class="amc-typing-dot"></div>
        <div class="amc-typing-dot"></div>
        <div class="amc-typing-dot"></div>
      </div>
    `;

    messagesEl.appendChild(indicator);
    scrollToBottom();
  }

  /**
   * Removes the typing indicator from the DOM.
   */
  function hideTypingIndicator() {
    isTyping = false;
    const indicator = document.getElementById("amc-typing-indicator");
    if (indicator) indicator.remove();
  }

  // ─────────────────────────────────────────────────────
  // Input Handling
  // ─────────────────────────────────────────────────────

  /**
   * Disables the input and send button while the bot is responding.
   */
  function setInputDisabled(disabled) {
    inputEl.disabled = disabled;
    sendBtn.disabled = disabled;
    if (!disabled) {
      inputEl.focus();
    }
  }

  /**
   * Auto-expands the textarea as the user types.
   */
  function autoResizeInput() {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 80) + "px";
  }

  // ─────────────────────────────────────────────────────
  // Core: Send Message to Backend
  // ─────────────────────────────────────────────────────

  /**
   * Main function to send a user message to the Flask backend,
   * get a GPT-4 response, and display it in the chat.
   *
   * Flow:
   * 1. Validate input
   * 2. Display user message in UI
   * 3. Add to conversation history
   * 4. Show typing indicator
   * 5. POST to /api/chat with message + history
   * 6. Hide typing indicator
   * 7. Display bot response
   * 8. Add bot response to history
   *
   * @param {string} [text] - Optional text to send (for quick replies)
   */
  async function sendMessage(text) {
    // Get message from input or use provided text
    const message = (text || inputEl.value).trim();

    if (!message) return;
    if (message.length > 1000) {
      addMessage("Your message is too long. Please keep it under 1000 characters.", "bot", true);
      return;
    }

    // Clear the textarea and reset its height
    if (!text) {
      inputEl.value = "";
      inputEl.style.height = "auto";
    }

    // Disable input while waiting for response
    setInputDisabled(true);

    // Render the user's message in the UI
    addMessage(message, "user");

    // Add to conversation history for GPT context
    conversationHistory.push({ role: "user", content: message });

    // Keep history at a reasonable size (last 10 turns = 20 messages)
    if (conversationHistory.length > 20) {
      conversationHistory = conversationHistory.slice(-20);
    }

    // Show bot is typing
    showTypingIndicator();

    try {
      // ── POST to Flask backend ───────────────────────
      const response = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({
          message: message,
          history: conversationHistory.slice(0, -1), // Send all history EXCEPT the message we just added (it's in `message`)
        }),
      });

      // ── Parse response ──────────────────────────────
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("Invalid response from server.");
      }

      hideTypingIndicator();

      if (response.ok && data.success && data.reply) {
        // Success — show bot reply
        addMessage(data.reply, "bot");
        // Add bot response to history for next turn
        conversationHistory.push({ role: "assistant", content: data.reply });
      } else {
        // API returned an error message
        const errMsg = data.error || "I'm sorry, I couldn't process your request. Please try again or contact the clinic directly.";
        addMessage(errMsg, "bot", true);
      }

    } catch (err) {
      // Network error or unexpected failure
      hideTypingIndicator();
      console.error("[AMC Chatbot] Request failed:", err);
      addMessage(
        "I'm having trouble connecting right now. Please try again in a moment, or contact Ali Medical Complex directly at +1 (555) 123-4567.",
        "bot",
        true
      );
    } finally {
      // Always re-enable input after response
      setInputDisabled(false);
      messageCount++;
    }
  }

  // ─────────────────────────────────────────────────────
  // Event Listeners
  // ─────────────────────────────────────────────────────

  // Toggle widget open/close when floating button is clicked
  toggleBtn.addEventListener("click", toggleWidget);

  // Close widget when X button in header is clicked
  closeBtn.addEventListener("click", closeWidget);

  // Send message when send button is clicked
  sendBtn.addEventListener("click", () => sendMessage());

  // Send message when Enter is pressed (Shift+Enter for new line)
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Auto-resize textarea as user types
  inputEl.addEventListener("input", autoResizeInput);

  // Close widget if user clicks outside (on the dark overlay on mobile)
  document.addEventListener("click", (e) => {
    if (
      isOpen &&
      !container.contains(e.target) &&
      !toggleBtn.contains(e.target)
    ) {
      // Only auto-close on mobile (full-screen mode)
      if (window.innerWidth <= 480) {
        closeWidget();
      }
    }
  });

  // ─────────────────────────────────────────────────────
  // Show notification badge after a delay
  // This draws the visitor's attention to the chatbot
  // ─────────────────────────────────────────────────────
  setTimeout(() => {
    if (!isOpen) {
      notifBadge.textContent = "1";
      notifBadge.classList.add("amc-visible");
    }
  }, 4000); // Show after 4 seconds on the page

  // ─────────────────────────────────────────────────────
  // Expose public API (optional — for advanced customization)
  // Clinic developers can call window.AMCChatbot.open() etc.
  // ─────────────────────────────────────────────────────
  window.AMCChatbot = {
    open: openWidget,
    close: closeWidget,
    toggle: toggleWidget,
    sendMessage: sendMessage,
  };

})(); // End of IIFE — keeps everything scoped, no global pollution
