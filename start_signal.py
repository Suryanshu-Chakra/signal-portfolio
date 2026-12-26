"""Launch the SIGNAL portfolio on a local web server and open it in a browser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        # Keep the terminal output focused on launch instructions.
        pass


def main():
    handler = partial(QuietHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    url = f"http://127.0.0.1:{port}/index.html"

    print("\nSIGNAL portfolio is running.")
    print(f"Open this address: {url}")
    print("Keep this window open while viewing the portfolio.")
    print("Press Ctrl+C here to stop the local server.\n")

    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSIGNAL server stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
