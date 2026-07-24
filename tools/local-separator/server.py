import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DATA_ROOT = ROOT
JOBS_DIR = DATA_ROOT / "jobs"
UPLOADS_DIR = DATA_ROOT / "uploads"
MODEL_NAME = "htdemucs_6s"
STEMS = ("vocals", "drums", "bass", "guitar", "other")


def json_response(handler, status, payload):
  body = json.dumps(payload).encode("utf-8")
  handler.send_response(status)
  handler.send_header("Content-Type", "application/json; charset=utf-8")
  handler.send_header("Access-Control-Allow-Origin", "*")
  handler.send_header("Content-Length", str(len(body)))
  handler.end_headers()
  handler.wfile.write(body)


def prepare_data_dirs():
  global DATA_ROOT, JOBS_DIR, UPLOADS_DIR

  try:
    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    return
  except OSError:
    DATA_ROOT = Path(tempfile.gettempdir()) / "musick-local-separator"
    JOBS_DIR = DATA_ROOT / "jobs"
    UPLOADS_DIR = DATA_ROOT / "uploads"
    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def safe_name(name):
  allowed = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_."
  cleaned = "".join(char if char in allowed else "_" for char in name)
  return cleaned.strip("._") or "track"


def parse_uploaded_file(handler):
  content_type = handler.headers.get("Content-Type", "")
  content_length = int(handler.headers.get("Content-Length", "0"))
  boundary_token = "boundary="
  if boundary_token not in content_type or content_length <= 0:
    raise ValueError("Upload invalido.")

  boundary = content_type.split(boundary_token, 1)[1].strip().strip('"').encode("utf-8")
  body = handler.rfile.read(content_length)

  for part in body.split(b"--" + boundary):
    if b'name="file"' not in part or b"\r\n\r\n" not in part:
      continue

    raw_headers, content = part.split(b"\r\n\r\n", 1)
    if content.endswith(b"\r\n"):
      content = content[:-2]
    disposition = next(
      (line.decode("utf-8", "ignore") for line in raw_headers.split(b"\r\n") if b"Content-Disposition" in line),
      "",
    )
    file_name = "track.m4a"
    if "filename=" in disposition:
      file_name = disposition.split("filename=", 1)[1].strip().strip('"')
    return file_name, content

  raise ValueError("Campo de arquivo nao encontrado.")


def run_demucs(input_path, job_dir):
  out_dir = job_dir / "demucs"
  command = [
    sys.executable,
    "-m",
    "demucs",
    "--name",
    MODEL_NAME,
    "--out",
    str(out_dir),
    str(input_path),
  ]
  subprocess.run(command, check=True)

  track_dir = out_dir / MODEL_NAME / input_path.stem
  if not track_dir.exists():
    candidates = list((out_dir / MODEL_NAME).glob("*"))
    if candidates:
      track_dir = candidates[0]

  result_dir = job_dir / "stems"
  result_dir.mkdir(parents=True, exist_ok=True)
  result = {}

  for stem in STEMS:
    source = track_dir / f"{stem}.wav"
    if not source.exists():
      continue
    target = result_dir / f"{stem}.wav"
    shutil.copyfile(source, target)
    result[stem] = f"/files/{job_dir.name}/stems/{target.name}"

  return result


class SeparatorHandler(BaseHTTPRequestHandler):
  def do_OPTIONS(self):
    self.send_response(204)
    self.send_header("Access-Control-Allow-Origin", "*")
    self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")
    self.end_headers()

  def do_GET(self):
    parsed = urllib.parse.urlparse(self.path)
    if parsed.path == "/health":
      json_response(self, 200, {"ok": True, "model": MODEL_NAME})
      return

    if parsed.path.startswith("/files/"):
      relative = parsed.path.replace("/files/", "", 1)
      file_path = (JOBS_DIR / relative).resolve()
      if not str(file_path).startswith(str(JOBS_DIR.resolve())) or not file_path.exists():
        json_response(self, 404, {"error": "Arquivo nao encontrado."})
        return

      self.send_response(200)
      self.send_header("Content-Type", "audio/wav")
      self.send_header("Access-Control-Allow-Origin", "*")
      self.send_header("Content-Length", str(file_path.stat().st_size))
      self.end_headers()
      with file_path.open("rb") as file:
        shutil.copyfileobj(file, self.wfile)
      return

    json_response(self, 404, {"error": "Rota nao encontrada."})

  def do_POST(self):
    if urllib.parse.urlparse(self.path).path != "/separate":
      json_response(self, 404, {"error": "Rota nao encontrada."})
      return

    content_type = self.headers.get("Content-Type", "")
    if "multipart/form-data" not in content_type:
      json_response(self, 400, {"error": "Envie a musica como multipart/form-data."})
      return

    try:
      uploaded_name, uploaded_content = parse_uploaded_file(self)
      original_name = safe_name(uploaded_name)
      job_id = f"{int(time.time())}-{safe_name(Path(original_name).stem)}"
      job_dir = JOBS_DIR / job_id
      upload_dir = UPLOADS_DIR / job_id
      job_dir.mkdir(parents=True, exist_ok=True)
      upload_dir.mkdir(parents=True, exist_ok=True)

      input_path = upload_dir / original_name
      with input_path.open("wb") as output:
        output.write(uploaded_content)

      stems = run_demucs(input_path, job_dir)
      if not stems:
        json_response(self, 500, {"error": "O Demucs terminou sem gerar stems."})
        return

      json_response(self, 200, {"jobId": job_id, "stems": stems})
    except subprocess.CalledProcessError:
      json_response(self, 500, {"error": "Falha ao rodar o Demucs. Confira se ele foi instalado com: python -m pip install demucs"})
    except ModuleNotFoundError:
      json_response(self, 500, {"error": "Demucs nao instalado. Rode: python -m pip install demucs"})
    except Exception as error:
      json_response(self, 500, {"error": str(error)})


def main():
  parser = argparse.ArgumentParser(description="Servidor local gratuito para separar instrumentos do Musick.")
  parser.add_argument("--host", default="0.0.0.0")
  parser.add_argument("--port", type=int, default=8765)
  args = parser.parse_args()

  prepare_data_dirs()

  server = ThreadingHTTPServer((args.host, args.port), SeparatorHandler)
  print(f"Musick separator rodando em http://{args.host}:{args.port}")
  print(f"Arquivos temporarios em: {DATA_ROOT}")
  print("Instale o modelo com: python -m pip install demucs")
  server.serve_forever()


if __name__ == "__main__":
  main()
