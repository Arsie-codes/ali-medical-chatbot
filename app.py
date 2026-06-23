"""
Ali Medical Complex - GPT-4 Chatbot Backend
============================================
Flask API server that powers the chatbot widget.
Handles chat requests, loads clinic data, and communicates with OpenAI GPT-4.

Author: Ali Medical Complex Dev Team
"""

import os
import json
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from openai import OpenAI, AuthenticationError, RateLimitError, APIConnectionError
from dotenv import load_dotenv

# ─────────────────────────────────────────────
# Absolute path to the directory this file lives in.
# Used to locate clinic_info.json, faqs.json, and static files
# regardless of which directory the server is launched from.
# ─────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ─────────────────────────────────────────────
# Load environment variables from .env file
# Must happen before OpenAI client init so the API key is available.
# ─────────────────────────────────────────────
load_dotenv(os.path.join(BASE_DIR, ".env"))

# ─────────────────────────────────────────────
# Initialize Flask application
# ─────────────────────────────────────────────
app = Flask(__name__)

# Allow cross-origin requests so the widget works on any external website
CORS(app, resources={r"/api/*": {"origins": "*"}})

# ─────────────────────────────────────────────
# Rate Limiting — prevent abuse of the API
# Limits: 60 requests per minute per IP address
# ─────────────────────────────────────────────
limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=["60 per minute"],
    storage_uri="memory://"
)

# ─────────────────────────────────────────────
# OpenAI Client — uses API key from .env file
# ─────────────────────────────────────────────
client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ─────────────────────────────────────────────
# Configuration — edit these values or use .env
# ─────────────────────────────────────────────
GPT_MODEL = os.getenv("GPT_MODEL", "gpt-4o")         # GPT model to use
MAX_TOKENS = int(os.getenv("MAX_TOKENS", "600"))       # Max tokens per response
TEMPERATURE = float(os.getenv("TEMPERATURE", "0.4"))   # Lower = more factual
MAX_MESSAGE_LENGTH = 1000                               # Max user input characters
MAX_HISTORY_TURNS = 10                                  # Max conversation turns to keep


# ─────────────────────────────────────────────
# Load Clinic Data from JSON files
# These files are loaded once at startup for performance
# ─────────────────────────────────────────────

def load_json_file(filepath):
    """
    Utility to safely load a JSON file.
    Returns the parsed data or an empty dict on error.
    """
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        print(f"[WARNING] File not found: {filepath}")
        return {}
    except json.JSONDecodeError as e:
        print(f"[ERROR] Invalid JSON in {filepath}: {e}")
        return {}


# Load clinic info and FAQs at startup using absolute paths
clinic_data = load_json_file(os.path.join(BASE_DIR, "clinic_info.json"))
faq_data = load_json_file(os.path.join(BASE_DIR, "faqs.json"))


def build_knowledge_base():
    """
    Builds a formatted text string of clinic info + FAQs.
    This is injected into the GPT system prompt so the AI
    has all the clinic context it needs to answer questions.
    """
    kb = []

    # ── Clinic Information ──────────────────────
    if clinic_data and "clinic" in clinic_data:
        c = clinic_data["clinic"]
        kb.append("=== CLINIC INFORMATION ===")
        kb.append(f"Name: {c.get('name', 'N/A')}")
        kb.append(f"Tagline: {c.get('tagline', 'N/A')}")
        kb.append(f"Phone: {c.get('phone', 'N/A')}")
        kb.append(f"Emergency Phone: {c.get('emergency_phone', 'N/A')}")
        kb.append(f"Email: {c.get('email', 'N/A')}")
        kb.append(f"Website: {c.get('website', 'N/A')}")

        addr = c.get("address", {})
        kb.append(f"Address: {addr.get('street')}, {addr.get('city')}, {addr.get('state')} {addr.get('zip')}, {addr.get('country')}")

        hours = c.get("working_hours", {})
        kb.append("\nWorking Hours:")
        kb.append(f"  Monday–Friday: {hours.get('monday_friday', 'N/A')}")
        kb.append(f"  Saturday: {hours.get('saturday', 'N/A')}")
        kb.append(f"  Sunday: {hours.get('sunday', 'N/A')}")
        kb.append(f"  Emergency: {hours.get('emergency', 'N/A')}")

        kb.append(f"\nDepartments: {', '.join(c.get('departments', []))}")
        kb.append(f"\nServices: {', '.join(c.get('services', []))}")
        kb.append(f"\nAccepted Insurance: {', '.join(c.get('insurance', []))}")

        booking = c.get("appointment_booking", {})
        kb.append(f"\nAppointment Booking:")
        kb.append(f"  Online: {booking.get('online', 'N/A')}")
        kb.append(f"  Phone: {booking.get('phone', 'N/A')}")
        kb.append(f"  Walk-ins: {booking.get('walk_ins', 'N/A')}")

    # ── FAQ Information ─────────────────────────
    if faq_data and "faqs" in faq_data:
        kb.append("\n\n=== FREQUENTLY ASKED QUESTIONS ===")
        for faq in faq_data["faqs"]:
            kb.append(f"\nCategory: {faq.get('category', 'General')}")
            kb.append(f"Q: {faq.get('question', '')}")
            kb.append(f"A: {faq.get('answer', '')}")

    return "\n".join(kb)


# Build knowledge base string once at startup
KNOWLEDGE_BASE = build_knowledge_base()


def build_system_prompt():
    """
    Builds the complete system prompt for GPT-4.
    Combines the assistant instructions with the clinic knowledge base.
    This tells GPT exactly how to behave and what data to use.
    """
    return f"""You are the official virtual assistant for Ali Medical Complex.

Your role is to help website visitors with questions about the clinic — such as opening hours, appointments, services, doctors, insurance, and general patient guidance.

STRICT RULES YOU MUST FOLLOW:
1. Answer questions ONLY using the clinic information and FAQ database provided below.
2. Do NOT make up, invent, or guess any facts, prices, doctor schedules, or medical information.
3. Do NOT provide medical diagnoses, treatment advice, or prescriptions under any circumstances.
4. Do NOT invent specific doctor names, their availability, or their consultation fees.
5. If a visitor asks something you don't have data for, politely say you don't have that information and direct them to contact Ali Medical Complex directly via phone or email.
6. Always be professional, warm, empathetic, and helpful in tone.
7. Keep your answers concise and clear — avoid overly long responses unless the question requires detail.
8. If a visitor seems to be in a medical emergency, immediately tell them to call emergency services (911) or the clinic's emergency line.
9. You may greet users, ask clarifying questions, and guide them to book appointments.
10. Always end with an offer to help further or direct them to the clinic's contact details if needed.

CLINIC KNOWLEDGE BASE:
{KNOWLEDGE_BASE}

Remember: You represent Ali Medical Complex professionally. Be accurate, helpful, and caring."""


# Build system prompt once at startup
SYSTEM_PROMPT = build_system_prompt()


# ─────────────────────────────────────────────
# API Routes
# ─────────────────────────────────────────────

@app.route("/")
def index():
    """
    Root endpoint — returns a simple status message.
    Useful for health checks and verifying the server is running.
    """
    return jsonify({
        "status": "running",
        "service": "Ali Medical Complex Chatbot API",
        "version": "1.0.0"
    })


@app.route("/api/chat", methods=["POST"])
@limiter.limit("30 per minute")  # Extra strict limit on the chat endpoint
def chat():
    """
    Main chat endpoint.
    Receives user messages, sends them to GPT-4 with clinic context,
    and returns the AI response.

    Request body (JSON):
    {
        "message": "user's question",
        "history": [          <- optional, previous messages for context
            {"role": "user", "content": "..."},
            {"role": "assistant", "content": "..."}
        ]
    }

    Response (JSON):
    {
        "reply": "assistant's response",
        "success": true
    }
    """

    # ── Parse and validate incoming request ──────
    try:
        data = request.get_json(force=True)
    except Exception:
        return jsonify({"success": False, "error": "Invalid JSON in request body."}), 400

    if not data:
        return jsonify({"success": False, "error": "Empty request body."}), 400

    # Get user message
    user_message = data.get("message", "").strip()

    # Validate message
    if not user_message:
        return jsonify({"success": False, "error": "Message cannot be empty."}), 400

    if len(user_message) > MAX_MESSAGE_LENGTH:
        return jsonify({
            "success": False,
            "error": f"Message too long. Maximum {MAX_MESSAGE_LENGTH} characters allowed."
        }), 400

    # Get conversation history (optional, for multi-turn context)
    history = data.get("history", [])

    # Validate and sanitize history
    clean_history = []
    for msg in history[-MAX_HISTORY_TURNS:]:  # Only keep recent turns
        if isinstance(msg, dict) and msg.get("role") in ("user", "assistant"):
            content = str(msg.get("content", ""))[:MAX_MESSAGE_LENGTH]
            clean_history.append({"role": msg["role"], "content": content})

    # ── Build messages array for GPT-4 ───────────
    # Structure: system prompt → conversation history → new user message
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT}
    ]
    messages.extend(clean_history)
    messages.append({"role": "user", "content": user_message})

    # ── Call GPT-4 via OpenAI API ─────────────────
    try:
        response = client.chat.completions.create(
            model=GPT_MODEL,
            messages=messages,
            max_tokens=MAX_TOKENS,
            temperature=TEMPERATURE,
        )

        # Extract the assistant's reply text
        reply = response.choices[0].message.content.strip()

        return jsonify({
            "success": True,
            "reply": reply
        })

    except AuthenticationError as e:
        print(f"[ERROR] OpenAI authentication failed — check your API key: {e}")
        return jsonify({
            "success": False,
            "error": "Chatbot configuration error. Please contact the clinic at +1 (555) 123-4567."
        }), 500

    except RateLimitError as e:
        print(f"[ERROR] OpenAI quota or rate limit exceeded: {e}")
        return jsonify({
            "success": False,
            "error": "The chatbot is temporarily busy. Please try again in a moment or call us at +1 (555) 123-4567."
        }), 429

    except APIConnectionError as e:
        print(f"[ERROR] Could not connect to OpenAI API: {e}")
        return jsonify({
            "success": False,
            "error": "I'm having trouble connecting right now. Please try again shortly or call +1 (555) 123-4567."
        }), 503

    except Exception as e:
        # Catch-all — log full error server-side, return safe message to client
        print(f"[ERROR] OpenAI API call failed: {type(e).__name__}: {e}")
        return jsonify({
            "success": False,
            "error": "I'm sorry, I'm experiencing technical difficulties. Please contact Ali Medical Complex directly at +1 (555) 123-4567."
        }), 500


@app.route("/api/clinic-info", methods=["GET"])
def get_clinic_info():
    """
    Returns clinic information as JSON.
    Used by the widget to display clinic name, tagline, etc.
    """
    if clinic_data and "clinic" in clinic_data:
        c = clinic_data["clinic"]
        return jsonify({
            "success": True,
            "name": c.get("name", "Ali Medical Complex"),
            "tagline": c.get("tagline", "Your Health, Our Priority"),
            "phone": c.get("phone", ""),
            "email": c.get("email", ""),
            "website": c.get("website", "")
        })
    return jsonify({"success": False, "error": "Clinic data not found."}), 500


@app.route("/api/faqs", methods=["GET"])
def get_faqs():
    """
    Returns all FAQs as JSON.
    Can be used by the widget to show quick-reply buttons.
    """
    if faq_data and "faqs" in faq_data:
        return jsonify({
            "success": True,
            "faqs": faq_data["faqs"]
        })
    return jsonify({"success": False, "error": "FAQ data not found."}), 500


@app.route("/chatbot.js")
def serve_chatbot_js():
    """
    Serves the main embed script (chatbot.js).
    This is the file that clinic owners add to their websites.
    """
    return send_from_directory(BASE_DIR, "chatbot.js", mimetype="application/javascript")


@app.route("/static/<path:filename>")
def serve_static(filename):
    """
    Serves static files (CSS, JS) for the widget.
    """
    return send_from_directory(os.path.join(BASE_DIR, "static"), filename)


# ─────────────────────────────────────────────
# Error Handlers
# ─────────────────────────────────────────────

@app.errorhandler(404)
def not_found(e):
    return jsonify({"success": False, "error": "Endpoint not found."}), 404


@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({"success": False, "error": "Method not allowed."}), 405


@app.errorhandler(429)
def rate_limit_exceeded(e):
    return jsonify({
        "success": False,
        "error": "Too many requests. Please slow down and try again shortly."
    }), 429


@app.errorhandler(500)
def server_error(e):
    return jsonify({"success": False, "error": "Internal server error."}), 500


# ─────────────────────────────────────────────
# Run the Application
# ─────────────────────────────────────────────

if __name__ == "__main__":
    # Verify API key is set before starting
    if not os.getenv("OPENAI_API_KEY"):
        print("[ERROR] OPENAI_API_KEY is not set. Please add it to your .env file.")
        exit(1)

    print("=" * 50)
    print("  Ali Medical Complex Chatbot Server")
    print("=" * 50)
    print(f"  Model: {GPT_MODEL}")
    print(f"  Max Tokens: {MAX_TOKENS}")
    print(f"  FAQs loaded: {len(faq_data.get('faqs', []))}")
    print("  Server running at: http://localhost:5000")
    print("=" * 50)

    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", 5000)),
        debug=os.getenv("FLASK_DEBUG", "false").lower() == "true"
    )
