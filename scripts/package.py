"""Build deterministic agent and standalone chat packages with Python 3."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
dist.mkdir(exist_ok=True)
files = ['SKILL.md', 'references/mode-snapshot.md', 'references/mode-handoff.md']
skill = (root / files[0]).read_text(encoding='utf-8')
header, body = skill.split('\n---\n', 1)
if 'name: distill' not in header or len(skill.split()) > 1500 or len(skill.splitlines()) > 220:
    raise ValueError('Check skill metadata and size limits')
with ZipFile(dist / 'distill.zip', 'w') as archive:
    for name in files:
        entry = ZipInfo('distill/' + name)
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, (root / name).read_bytes())
(dist / 'distill-chat.md').write_text(body.lstrip(), encoding='utf-8')
