"""Receive only checked public fields from the separate read-only collection job."""
import json
from pathlib import Path
import re
import shutil
import sys
if __package__:
    from .rain import validate
    from .restore_met import manifest, checksum, RUN
else:
    from rain import validate
    from restore_met import manifest, checksum, RUN

def save(source, target, run=None):
    files=list(source.iterdir())
    for f in files:
        if f.is_symlink() or not f.is_file() or f.stat().st_size>4_000_000:
            raise ValueError('Unexpected archive item')
        if re.fullmatch(r'(?:status|stations|models|\d{4}-\d\d-\d\d)\.json', f.name):
            if not isinstance(json.loads(f.read_text()),dict): raise ValueError('Invalid document')
        elif f.name=='rain.json':
            previous=target/f.name
            if not previous.exists() or f.read_bytes()!=previous.read_bytes():
                validate(json.loads(f.read_text()),json.loads(previous.read_text()) if previous.exists() else None)
        elif re.fullmatch(r'map-\d{10}-(temperature|cloud|pressure|rain|land)-\d{2}\.png',f.name):
            if not f.read_bytes().startswith(b'\x89PNG\r\n\x1a\n'): raise ValueError('Invalid image')
        else:
            raise ValueError('Unexpected filename')
    status=json.loads((source/'status.json').read_text())
    if status['checked']<json.loads((target/'status.json').read_text())['checked']:
        raise ValueError('Stale replay')
    if not all((source/(day+'.json')).is_file() for day in status['dates']):
        raise ValueError('Incomplete download')
    if run:
        if not RUN.fullmatch(run):raise ValueError('Invalid workflow run')
        models=json.loads((source/'models.json').read_text())
        data=models['MAP_IMAGES']
        expected=manifest(data)
        if set(expected)!={f.name for f in files if f.suffix=='.png'}:
            raise ValueError('Missing or unexpected forecast maps')
        for name,frame in expected.items():frame['sha256']=checksum(source/name)
        data['artifactRun']=run
        (source/'models.json').write_text(json.dumps(models,separators=(',',':'),sort_keys=True)+'\n')
        files=[f for f in files if f.suffix=='.json']
    for old in target.glob('map-*.png'):
        if run or not (source/old.name).is_file(): old.unlink()
    for f in files: shutil.copyfile(f,target/f.name)

if __name__=='__main__':
    save(Path(sys.argv[1]),Path('uk/data'),sys.argv[2])
