#!/usr/bin/env python3
"""
Flask API Server for Hugging Face Space
Bypasses ZeroGPU limitations by running directly on the Space via SSH
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import sys
import os

# Import your existing app functions
try:
    from app import generate_qr_code
    print("✅ Successfully imported generate_qr_code from app.py")
except ImportError as e:
    print(f"❌ Failed to import generate_qr_code: {e}")
    print("Make sure this file is in the same directory as app.py")
    sys.exit(1)

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({"status": "healthy", "message": "Flask API server is running"})

@app.route('/api/ai/generate-qr', methods=['POST'])
def generate_qr_api():
    """
    API endpoint that matches your local server format
    Expects: {"prompt": "...", "url": "..."}
    """
    try:
        data = request.get_json()

        if not data:
            return jsonify({"error": "No JSON data provided"}), 400

        prompt = data.get('prompt', '')
        url = data.get('url', '')

        if not prompt or not url:
            return jsonify({"error": "Both 'prompt' and 'url' are required"}), 400

        print(f"🎨 Generating QR code with prompt: {prompt[:50]}...")
        print(f"🔗 URL: {url}")

        # Call your existing ComfyUI function
        result = generate_qr_code(prompt, url)

        if result:
            return jsonify({
                "success": True,
                "image": result,
                "prompt": prompt,
                "url": url
            })
        else:
            return jsonify({"error": "Failed to generate QR code"}), 500

    except Exception as e:
        print(f"❌ Error in generate_qr_api: {str(e)}")
        return jsonify({"error": f"Server error: {str(e)}"}), 500

@app.route('/gradio/predict', methods=['POST'])
def gradio_compatibility():
    """
    Gradio-compatible endpoint for fallback
    Expects: {"data": [prompt, url]}
    """
    try:
        data = request.get_json()

        if not data or 'data' not in data:
            return jsonify({"error": "Invalid Gradio format"}), 400

        gradio_data = data['data']
        if len(gradio_data) < 2:
            return jsonify({"error": "Gradio data must contain [prompt, url]"}), 400

        prompt = gradio_data[0]
        url = gradio_data[1]

        print(f"🎨 Gradio API: Generating QR code with prompt: {prompt[:50]}...")

        result = generate_qr_code(prompt, url)

        if result:
            return jsonify({
                "data": [result],
                "is_generating": False,
                "duration": 0,
                "average_duration": 0
            })
        else:
            return jsonify({"error": "Failed to generate QR code"}), 500

    except Exception as e:
        print(f"❌ Error in gradio_compatibility: {str(e)}")
        return jsonify({"error": f"Server error: {str(e)}"}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8080))
    host = '0.0.0.0'

    print(f"🚀 Starting Flask API server on {host}:{port}")
    print(f"📡 Endpoints available:")
    print(f"   • POST /api/ai/generate-qr (MemryBox format)")
    print(f"   • POST /gradio/predict (Gradio format)")
    print(f"   • GET /health (Health check)")

    app.run(host=host, port=port, debug=True)