"""게임 서버: 같은 Wi-Fi의 휴대폰에서 접속. assets/raw, tools 는 내보내지 않는다."""
import http.server, os, socket

PORT = 8717
ROOT = os.path.dirname(os.path.abspath(__file__))
FILES = {".", "index.html", "style.css", "manifest.webmanifest"}
DIRS = ("js/", "assets/img/")


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".webp": "image/webp", ".webmanifest": "application/manifest+json"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def send_head(self):
        rel = os.path.relpath(self.translate_path(self.path), ROOT).replace(os.sep, "/")
        if rel not in FILES and not rel.startswith(DIRS):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    print(f"\n  휴대폰 Chrome 주소창에 입력:  http://{lan_ip()}:{PORT}\n  (끝내려면 이 창을 닫으세요)\n")
    http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
