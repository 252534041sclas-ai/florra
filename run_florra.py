import socket
import subprocess
import sys
import time
import os
import webbrowser

WEB_PORT = 3000
WEB_URL = f"http://localhost:{WEB_PORT}"


def wait_for_port(port, host="127.0.0.1", timeout=15.0):
    """Wait until a local TCP port accepts connections."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.settimeout(0.5)
            if sock.connect_ex((host, port)) == 0:
                return True
        time.sleep(0.25)
    return False


def run_servers(open_browser=True):
    base_path = os.path.dirname(os.path.abspath(__file__))

    # Paths
    django_path = os.path.join(base_path, "backend", "myproject")
    chatbot_path = os.path.join(base_path, "backend", "customer_ai")
    web_path = os.path.join(base_path, "web")

    print("🚀 Starting Florra Unified Server...")

    # 1. Start Chatbot (FastAPI)
    print("🤖 Launching AI Chatbot on Port 8000...")
    chatbot_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "chatbot_api:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=chatbot_path
    )

    # 2. Start Main Backend (Django)
    print("📊 Launching Main Backend on Port 8001...")
    django_proc = subprocess.Popen(
        [sys.executable, "manage.py", "runserver", "0.0.0.0:8001"],
        cwd=django_path
    )

    # 3. Start Web Frontend (Static Server)
    print(f"🌐 Launching Web Frontend on Port {WEB_PORT}...")
    web_proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(WEB_PORT), "--directory", web_path],
        cwd=web_path
    )

    print("\n✅ All services launching:")
    print(f"   • Web App:      {WEB_URL}")
    print("   • AI Chatbot:   http://localhost:8000")
    print("   • Main Backend: http://localhost:8001")

    if open_browser:
        if wait_for_port(WEB_PORT):
            print(f"\n🔗 Opening {WEB_URL} in your browser...")
            webbrowser.open(WEB_URL)
        else:
            print(f"\n⚠️ Web server did not respond on port {WEB_PORT} yet; open {WEB_URL} manually.")

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n🛑 Stopping servers...")
        for proc in (web_proc, chatbot_proc, django_proc):
            if proc.poll() is None:
                proc.terminate()
        print("✅ Servers stopped.")


if __name__ == "__main__":
    no_browser = "--no-browser" in sys.argv
    run_servers(open_browser=not no_browser)
