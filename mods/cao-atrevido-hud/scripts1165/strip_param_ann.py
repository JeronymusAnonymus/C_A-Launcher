import struct, sys, zipfile, os, shutil
# Remove RuntimeVisible/InvisibleParameterAnnotations method attributes (compile classpath only)
def strip(data):
    if data[:4] != b'\xca\xfe\xba\xbe': return data
    pos=8
    cp_count=struct.unpack_from('>H',data,pos)[0]; pos+=2
    utf8={}
    i=1
    while i<cp_count:
        tag=data[pos]; pos+=1
        if tag==1:
            ln=struct.unpack_from('>H',data,pos)[0]; pos+=2
            utf8[i]=data[pos:pos+ln].decode('utf-8','replace'); pos+=ln
        elif tag in (7,8,16,19,20): pos+=2
        elif tag==15: pos+=3
        elif tag in (3,4,9,10,11,12,17,18): pos+=4
        elif tag in (5,6): pos+=8; i+=1
        else: return data
        i+=1
    out=bytearray(data[:pos])
    # access, this, super, interfaces
    pos+=6
    ifaces=struct.unpack_from('>H',data,pos)[0]; pos+=2+2*ifaces
    out+=data[len(out):pos]
    for section in range(2):  # fields, methods
        count=struct.unpack_from('>H',data,pos)[0]; out+=data[pos:pos+2]; pos+=2
        for _ in range(count):
            start=pos; pos+=6
            acount=struct.unpack_from('>H',data,pos)[0]; pos+=2
            attrs=[]
            for _ in range(acount):
                astart=pos
                name_idx=struct.unpack_from('>H',data,pos)[0]; pos+=2
                alen=struct.unpack_from('>I',data,pos)[0]; pos+=4
                pos+=alen
                if section==1 and utf8.get(name_idx) in ('RuntimeVisibleParameterAnnotations','RuntimeInvisibleParameterAnnotations'):
                    continue
                attrs.append(data[astart:pos])
            out+=data[start:start+6]+struct.pack('>H',len(attrs))+b''.join(attrs)
    out+=data[pos:]
    return bytes(out)
for src in sys.argv[1:]:
    dst=src.replace('.jar','-stripped.jar')
    zin=zipfile.ZipFile(src); zout=zipfile.ZipFile(dst,'w',zipfile.ZIP_DEFLATED)
    n=0
    for item in zin.infolist():
        d=zin.read(item.filename)
        if item.filename.endswith('.class'):
            d2=strip(d)
            if d2!=d: n+=1
            d=d2
        zout.writestr(item,d)
    zout.close(); print(dst,'classes alteradas',n)
