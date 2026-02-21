#!/usr/bin/env python3

import sys
import os
import io
import base64
from flask import Flask, request, jsonify
from flask_cors import CORS

# Clear sys.argv to prevent ComfyUI argument parser conflicts
original_argv = sys.argv.copy()
sys.argv = [sys.argv[0]]  # Keep only script name

# Set environment variable to avoid Gradio launch
os.environ['GRADIO_SERVER_PORT'] = '8081'

# Add current directory to Python path
sys.path.insert(0, '/home/user/app')

print("Loading ComfyUI components...")

# Import the generate_qr_code function
try:
    # Import without executing the main block
    import importlib.util

    # Read and filter app.py content
    with open('/home/user/app/app.py', 'r') as f:
        content = f.read()

    # Remove the main execution block that causes conflicts
    lines = content.split('\n')
    filtered_lines = []
    skip_main = False

    for line in lines:
        if 'if __name__ == "__main__":' in line:
            skip_main = True
        if 'demo.queue().launch(' in line:
            skip_main = True
        if not skip_main:
            filtered_lines.append(line)

    # Create a temporary module
    temp_globals = {}
    exec('\n'.join(filtered_lines), temp_globals)

    # Extract the function we need
    generate_qr_code = temp_globals.get('generate_qr_code')

    if generate_qr_code is None:
        raise Exception("generate_qr_code function not found")

    print("✅ Successfully loaded generate_qr_code function")

except Exception as e:
    print(f"❌ Failed to load app.py: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

# Create Flask app
flask_app = Flask(__name__)
CORS(flask_app)

@flask_app.route('/health', methods=['GET'])
def health_check():
    return jsonify({"status": "healthy", "message": "Flask API server is running"})

@flask_app.route('/api/ai/generate-qr', methods=['POST'])
def generate_qr_api():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No JSON data provided"}), 400

        prompt = data.get('prompt', '')
        url = data.get('url', '')

        if not prompt or not url:
            return jsonify({"error": "Both 'prompt' and 'url' are required"}), 400

        print(f"🎨 Generating QR code with prompt: {prompt[:50]}...")

        # Call the generate_qr_code function with size constraint
        # The ComfyQR node has a max size limit of 512 pixels
        # Shorten URL if it's too long to reduce QR complexity
        if len(url) > 50:
            print(f"⚠️ URL too long ({len(url)} chars), shortening...")
            # Create a shorter hash-based URL
            import hashlib
            url_hash = hashlib.md5(url.encode()).hexdigest()[:12]
            short_url = f"memrybox://{url_hash}"
            print(f"📏 Shortened: {url} -> {short_url}")
            url = short_url

        try:
            result = generate_qr_code(prompt, url)
        except Exception as e:
            if "exceed max size" in str(e) or "QR dimensions" in str(e):
                print(f"⚠️ QR still too complex, using minimal URL...")
                # Final fallback: very short URL
                import time
                minimal_url = f"memrybox://{int(time.time()) % 100000}"
                print(f"🔬 Minimal: {minimal_url}")
                result = generate_qr_code(prompt, minimal_url)
            else:
                raise e

        if result:
            # Convert PIL Image to base64 string
            if hasattr(result, 'save'):  # PIL Image
                buffer = io.BytesIO()
                result.save(buffer, format='PNG')
                img_str = base64.b64encode(buffer.getvalue()).decode()
            else:  # Already base64 string
                img_str = result if result.startswith('data:') else f"data:image/png;base64,{result}"

            return jsonify({
                "success": True,
                "image": f"data:image/png;base64,{img_str}" if not img_str.startswith('data:') else img_str,
                "prompt": prompt,
                "url": url
            })
        else:
            return jsonify({"error": "Failed to generate QR code"}), 500

    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Server error: {str(e)}"}), 500

if __name__ == '__main__':
    # Restore original argv for any other imports that might need it
    sys.argv = original_argv

    # Use environment variables instead of command line args
    port = int(os.environ.get('FLASK_PORT', 8081))
    host = os.environ.get('FLASK_HOST', '0.0.0.0')

    print(f"🚀 Starting Flask API server on {host}:{port}")
    print(f"📡 Available endpoints:")
    print(f"   • GET  /health")
    print(f"   • POST /api/ai/generate-qr")

    flask_app.run(host=host, port=port, debug=True)