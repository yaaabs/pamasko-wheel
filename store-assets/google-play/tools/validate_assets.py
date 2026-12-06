"""Validate the draft pack and write a reproducible file manifest."""
import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def main():
    spec = json.loads((ROOT / 'asset-specs.json').read_text(encoding='utf-8'))
    copy = json.loads((ROOT / 'screenshots.json').read_text(encoding='utf-8'))
    provenance = json.loads((ROOT / 'capture-manifest.json').read_text(encoding='utf-8'))
    errors, files = [], []
    for entry in provenance['captures']:
        path = ROOT / entry['path']
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
            errors.append(f"Capture changed or missing: {entry['path']}")
    for locale in spec['locales']:
        folder = ROOT / 'exports' / locale
        expected = {'app-icon.png': 'icon', 'feature-graphic.jpg': 'feature'}
        for item in copy[locale]:
            expected['screenshots/' + item['capture']] = 'screenshot'
            source = ROOT / 'source-captures' / locale / item['capture']
            if not source.is_file() or not all(item.get(key) for key in ('headline', 'caption', 'alt')):
                errors.append(f'Missing capture or text: {locale}/{item}')
        actual = {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}
        if actual != set(expected):
            errors.append(f'Unexpected/missing exports in {locale}: {actual ^ set(expected)}')
        if len(copy[locale]) != spec['assets']['screenshot']['count']:
            errors.append(f'Wrong screenshot count in {locale}')
        for name, kind in expected.items():
            path = folder / name
            if not path.is_file():
                continue
            rule = spec['assets'][kind]
            with Image.open(path) as im:
                im.load()
                if list(im.size) != rule['size'] or im.mode != rule['mode'] or im.format != rule['format']:
                    errors.append(f'Invalid image: {path}')
            size = path.stat().st_size
            if size > rule.get('max_bytes', 15 * 1024 * 1024):
                errors.append(f'Oversized: {path}')
            files.append({'path':path.relative_to(ROOT).as_posix(), 'bytes':size,
                          'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
    report = {'status':'FAIL' if errors else 'PASS_FORMAT_CHECKS_ONLY',
              'publication_ready':False, 'errors':errors, 'files':files,
              'remaining':['Native Android recapture and review', 'Human Filipino copy review',
                           'Play eligibility determination', 'Native video recording']}
    (ROOT / 'validation-report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(f"{report['status']}: {len(files)} exports; {len(errors)} errors. Publication approval remains open.")
    for error in errors:
        print(error)
    raise SystemExit(bool(errors))


if __name__ == '__main__':
    main()
