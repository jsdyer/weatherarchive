"""Verify a rolling forecast archive without growing Git history with every PNG."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.request import urlopen

IMAGE = re.compile(r'map-(\d{10})-(temperature|cloud|pressure|rain|land)-(\d{2})\.png')
RUN = re.compile(r'[1-9][0-9]{1,19}')
LIMIT = 4_000_000

def manifest(data):
    expected={(layer,hour) for layer in ('temperature','rain','cloud','pressure')
              for hour in range(0,25,3)}
    runs={}
    result={}
    masks=0
    for frame in data['frames']:
        name=frame['file']
        match=IMAGE.fullmatch(name)
        if not match or name in result:
            raise ValueError('Unexpected forecast file')
        run,kind,step=match.groups()
        hour=int(step)
        if kind!=frame['product'] or hour!=frame['hours'] or frame['region']!='Europe':
            raise ValueError('Mismatched map')
        if kind=='land':
            masks+=1
            if hour:raise ValueError('Unexpected land mask hour')
        else:
            runs.setdefault(run,set()).add((kind,hour))
        result[name]=frame
    if not 1<=len(runs)<=2 or masks>1 or any(r!=expected for r in runs.values()):
        raise ValueError('Incomplete forecast coverage')
    return result

def checksum(file):
    if file.is_symlink() or not file.is_file() or file.stat().st_size>LIMIT:
        raise ValueError('Unexpected map file')
    image=file.read_bytes()
    if not image.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Invalid image')
    return sha256(image).hexdigest()

def from_site(source,files):
    # Recovery path for an expired build artifact. No credentials are sent.
    def download(name):
        with urlopen('https://coolcode.ca/weatherarchive/uk/data/'+name,timeout=15) as r:
            (source/name).write_bytes(r.read(LIMIT+1))
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(download,files))

def restore(target):
    data=json.loads((target/'models.json').read_text())['MAP_IMAGES']
    run=data.get('artifactRun')
    if not run:return  # Initial collection already contains the pictures.
    if not RUN.fullmatch(run):raise ValueError('Invalid forecast workflow run')
    files=manifest(data)
    with tempfile.TemporaryDirectory() as tmp:
        source=Path(tmp)
        try:
            subprocess.run(['gh','run','download',run,'--name','met-office-archive','--dir',tmp],
                           check=True,timeout=100)
        except (subprocess.SubprocessError,FileNotFoundError):
            print('Falling back to the published forecast maps.')
            source=source/'published'
            source.mkdir()
            from_site(source,files)
        for name,frame in files.items():
            if checksum(source/name)!=frame['sha256']:
                raise ValueError('Map checksum mismatch')
        for name in files:shutil.copyfile(source/name,target/name)
        print('Restored and checked',len(files),'weather maps from run',run,flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--optional',action='store_true')
    args=parser.parse_args()
    try:
        restore(args.folder)
    except Exception:
        if not args.optional:raise
        print('::warning::Previous forecast unavailable. Attempting a fresh collection.')
