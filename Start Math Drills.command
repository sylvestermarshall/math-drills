#!/bin/zsh
cd -- "${0:A:h}"
print 'Math Drills is starting at http://127.0.0.1:8000'
print 'Keep this window open while practising. Press Control-C to stop.'
(sleep 1; open 'http://127.0.0.1:8000') &
python3 -m http.server 8000 --bind 127.0.0.1
