"""Build an independent HTTP transport for the same verified static client."""
from base64 import b64encode
from pathlib import Path
import json

root = Path(__file__).resolve().parent
public = root / "dist"
types = {".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".webp": "image/webp", ".woff": "font/woff",
         ".zip": "application/zip", ".txt": "text/plain; charset=utf-8"}
assets = {}
for item in sorted(public.rglob("*")):
    rel = item.relative_to(public)
    if item.is_file() and item.suffix in types and rel.parts[0] not in {"server", ".openai", "_qa"}:
        assets["/" + rel.as_posix()] = [types[item.suffix], b64encode(item.read_bytes()).decode("ascii")]
handler = """
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const name = url.pathname === "/" ? "/index.html" : url.pathname;
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {status: 405, headers: {Allow: "GET, HEAD"}});
    }
    const resource = resources[name];
    if (!resource) return new Response("File not found", {status: 404});
    const [type, base64] = resource;
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return new Response(request.method === "HEAD" ? null : bytes, {headers: {
      "Content-Type": type, "Content-Length": String(bytes.length),
      "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"
    }});
  }
};
"""
target = public / "server" / "index.js"
target.parent.mkdir(exist_ok=True)
target.write_text("const resources = " + json.dumps(assets, separators=(",", ":")) + ";\n" + handler)
manifest = public / ".openai" / "hosting.json"
manifest.parent.mkdir(exist_ok=True)
manifest.write_text((root / ".openai" / "hosting.json").read_text())
print(f"Built a self-contained Worker for {len(assets)} client resources.")

