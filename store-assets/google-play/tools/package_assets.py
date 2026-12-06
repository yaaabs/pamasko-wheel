"""Create a draft delivery archive after asset validation."""
import argparse
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    target = args.output.resolve()
    if target.is_relative_to(ROOT):
        parser.error('Choose an output outside the source pack to prevent recursive packaging.')
    subprocess.run([sys.executable, str(ROOT / 'tools/validate_assets.py')], check=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(ROOT.rglob('*')):
            relative = path.relative_to(ROOT)
            if relative.parts[:2] in {('video', 'renders'), ('video', 'recordings')}:
                continue
            if any(part in {'node_modules', '.agents', '.git', '__pycache__'} for part in relative.parts):
                continue
            if relative.parts[:2] in {('remotion-project', 'public'), ('remotion-project', 'renders'),
                                     ('remotion-project', 'recordings')}:
                continue
            if path.name == '.env' or (path.name.startswith('.env.') and path.name != '.env.example'):
                continue
            if path.is_file() and '__pycache__' not in relative.parts and path.suffix != '.pyc':
                archive.write(path, 'pamasko-wheel-assets/' + relative.as_posix())
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise RuntimeError('Archive integrity check failed')
    print(f'Draft pack: {target} ({target.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
