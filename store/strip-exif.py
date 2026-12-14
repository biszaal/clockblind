# Drops the eXIf chunk from PNGs, in place. capture.sh runs it after ffmpeg has
# applied the orientation, so no viewer rotates the picture a second time.
import struct, sys
for path in sys.argv[1:]:
    d = open(path, 'rb').read()
    out, i = [d[:8]], 8
    while i < len(d):
        n, = struct.unpack('>I', d[i:i+4])
        if d[i+4:i+8] != b'eXIf':
            out.append(d[i:i+12+n])
        i += 12 + n
    open(path, 'wb').write(b''.join(out))
