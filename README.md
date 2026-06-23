# Ali Medical Complex — GPT-4 Chatbot Widget

A professional, embeddable chatbot widget powered by GPT-4 for Ali Medical Complex. Install it on any website with a single `<script>` tag — no coding required.

---

## Features

- **GPT-4 powered** — intelligent answers based on real clinic data
- **Single-line embed** — one `<script>` tag installs it on any website
- **Floating widget** — non-intrusive, bottom-right chat button
- **Session memory** — maintains conversation context within a visit
- **Quick replies** — pre-built chips for common questions
- **Mobile responsive** — full-screen on mobile, compact on desktop
- **Rate limited** — 60 requests/min per IP to prevent abuse
- **Zero-config embed** — widget auto-detects the backend server URL

---

## Project Structure

```
ali-medical-chatbot/
├── app.py              ← Flask backend server
├── chatbot.js          ← The single embed file (add this to any website)
├── clinic_info.json    ← Edit this to update clinic details
├── faqs.json           ← Edit this to update FAQs
├── requirements.txt    ← Python dependencies
├── .env.example        ← Copy to .env and fill in your API key
├── static/
│   ├── widget.css      ← All widget styles
│   └── widget.js       ← Widget behavior (chat, send, render)
├── templates/
│   └── widget.html     ← Demo/test page
└── README.md
```

---

## 1. Installation (Local Development)

### Prerequisites
- Python 3.9 or higher
- pip (Python package manager)
- An OpenAI API key

### Steps

```bash
# 1. Clone or download the project
cd ali-medical-chatbot

# 2. Create a virtual environment
python -m venv venv

# On Windows:
venv\Scripts\activate

# On Mac/Linux:
source venv/bin/activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Set up your environment file
cp .env.example .env
# Then open .env in a text editor and add your OpenAI API key

# 5. Run the server
python app.py
```

The server will start at: **http://localhost:5000**

---

## 2. OpenAI API Setup

1. Go to [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Click **"Create new secret key"**
3. Copy the key (you won't see it again)
4. Open your `.env` file and set:
   ```
   OPENAI_API_KEY=sk-your-key-here
   ```

> **Cost note:** GPT-4o costs approximately $0.005 per conversation turn (input + output). For a clinic with 100 chats/day, expect roughly $15–30/month.

---

## 3. Running Locally

After setup, visit these URLs to test:

| URL | Description |
|-----|-------------|
| `http://localhost:5000` | API health check |
| `http://localhost:5000/templates/widget.html` | Live widget demo |
| `http://localhost:5000/api/chat` | Chat API endpoint (POST) |
| `http://localhost:5000/api/faqs` | View loaded FAQs (GET) |
| `http://localhost:5000/api/clinic-info` | View clinic info (GET) |

---

## 4. Deploying to a VPS (Ubuntu/Debian)

```bash
# 1. Install Python and Nginx
sudo apt update && sudo apt install python3 python3-pip python3-venv nginx -y

# 2. Upload your project files to /var/www/ali-medical-chatbot/

# 3. Set up virtual environment and install dependencies
cd /var/www/ali-medical-chatbot
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt gunicorn

# 4. Create .env file with your API key
nano .env

# 5. Run with Gunicorn (production WSGI server)
gunicorn -w 4 -b 0.0.0.0:5000 app:app --daemon

# 6. Configure Nginx as a reverse proxy
sudo nano /etc/nginx/sites-available/chatbot
```

Nginx config:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/chatbot /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl restart nginx
```

Add SSL with Certbot:
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d your-domain.com
```

---

## 5. Deploying to Render (Free/Easy)

[Render](https://render.com) is the easiest way to deploy for free.

1. Push your project to GitHub
2. Go to [render.com](https://render.com) → **New → Web Service**
3. Connect your GitHub repo
4. Set these values:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app`
   - **Environment:** Python 3
5. Add Environment Variables:
   - `OPENAI_API_KEY` → your key
   - `GPT_MODEL` → `gpt-4o`
   - `FLASK_DEBUG` → `false`
6. Click **Deploy**

Render gives you a URL like `https://ali-medical-chatbot.onrender.com`

---

## 6. Customizing Clinic Data

Open **`clinic_info.json`** and edit any values:

```json
{
  "clinic": {
    "name": "Ali Medical Complex",
    "phone": "+1 (555) 123-4567",
    "email": "info@alimedicalcomplex.com",
    "address": { "street": "123 Healthcare Ave", ... },
    "working_hours": {
      "monday_friday": "8:00 AM – 8:00 PM",
      ...
    }
  }
}
```

Restart the server after changes: `python app.py`

---

## 7. Editing FAQs

Open **`faqs.json`** and add, edit, or remove FAQ entries:

```json
{
  "faqs": [
    {
      "id": 11,
      "category": "Parking",
      "question": "Is there parking available?",
      "answer": "Yes, free parking is available for all patients..."
    }
  ]
}
```

- Each FAQ needs: `id`, `category`, `question`, `answer`
- The GPT-4 model reads all FAQs automatically on restart
- No code changes needed — just edit the JSON

---

## 8. Generating the Embed Code

Once your server is deployed and running, the embed code is:

```html
<script src="https://YOUR-DOMAIN.com/chatbot.js"></script>
```

Replace `YOUR-DOMAIN.com` with your actual server domain or IP address.

**Examples:**
```html
<!-- Render deployment -->
<script src="https://ali-medical-chatbot.onrender.com/chatbot.js"></script>

<!-- VPS with domain -->
<script src="https://chatbot.alimedicalcomplex.com/chatbot.js"></script>

<!-- VPS with IP address -->
<script src="http://123.456.789.0:5000/chatbot.js"></script>
```

---

## 9. Installing on a Client Website

Give your client this single line of HTML and tell them to paste it just before the closing `</body>` tag on their website:

```html
<script src="https://your-domain.com/chatbot.js"></script>
```

**That's it.** The chatbot will automatically:
- Inject its CSS styles
- Create the floating button
- Load the chat panel
- Connect to the backend API

**WordPress users:** Paste the script in **Appearance → Theme Editor → footer.php** just before `</body>`, or use a plugin like "Insert Headers and Footers."

**Squarespace users:** Go to **Settings → Advanced → Code Injection → Footer** and paste the script there.

**Wix users:** Use the Wix **Custom Code** feature under Settings → Custom Code → Add Code → Body.

---

## Security Notes

- Your `OPENAI_API_KEY` is stored in `.env` and **never sent to the browser**
- All API calls are made server-side from Flask to OpenAI
- Input is validated and sanitized before being sent to GPT
- Rate limiting prevents abuse (60 requests/minute per IP)
- CORS is configured to allow all origins (required for the embed to work)
- The chatbot will never reveal your API key or internal system prompt

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `OPENAI_API_KEY is not set` | Add your key to `.env` file |
| Widget doesn't appear | Check browser console for JS errors |
| CORS error | Make sure Flask-CORS is installed and server is running |
| "Technical difficulties" error | Check your OpenAI API key is valid and has credits |
| Widget appears but can't send | Verify the backend URL in `chatbot.js` is correct |

---

## License

Open source — free to use, modify, and deploy for your clinic.
