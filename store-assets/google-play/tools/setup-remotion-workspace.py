"""Materialize the versioned Remotion template without overwriting user edits."""
import argparse
from pathlib import Path
from shutil import copy2

SOURCE = Path(__file__).resolve().parents[1] / 'remotion-project'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--destination', type=Path, required=True)
    args = parser.parse_args()
    destination = args.destination.resolve()
    if destination == SOURCE or destination.is_relative_to(SOURCE):
        parser.error('Use a separate directory outside the source template.')
    copies = []
    for source in sorted(SOURCE.rglob('*')):
        if not source.is_file():
            continue
        relative = source.relative_to(SOURCE)
        if any(part in {'node_modules', 'public', 'renders', 'recordings', '.agents', '.git', '__pycache__'} for part in relative.parts):
            continue
        if source.name == '.env' or (source.name.startswith('.env.') and source.name != '.env.example'):
            continue
        target = destination / relative
        if target.suffix == '.template':
            target = target.with_suffix('')
        if target.exists() and target.read_bytes() != source.read_bytes():
            raise RuntimeError(f'Refusing to overwrite existing edits: {target}')
        copies.append((source, target))
    for source, target in copies:
        target.parent.mkdir(parents=True, exist_ok=True)
        copy2(source, target)
    print(f'Prepared {len(copies)} source files in {destination}')


if __name__ == '__main__':
    main()
