"""Local HTTP bearer gate; not an OAuth implementation."""
import hmac
import re
from pathlib import Path

def load_token(path):
    token=Path(path).read_text(encoding='ascii').strip()
    if not re.fullmatch(r'[A-Za-z0-9_-]{43,128}', token):
        raise ValueError('Se requiere un token aleatorio base64url de al menos 43 caracteres')
    return token.encode('ascii')

class BearerGate:
    def __init__(self, app, token):
        self.app, self.expected = app, b'Bearer '+token
    async def __call__(self, scope, receive, send):
        if scope['type']=='lifespan':
            return await self.app(scope, receive, send)
        if scope['type']!='http':
            return
        headers=[v for k,v in scope.get('headers',[]) if k.lower()==b'authorization']
        if len(headers)==1 and hmac.compare_digest(headers[0],self.expected):
            return await self.app(scope,receive,send)
        await send({'type':'http.response.start','status':401,'headers':[(b'www-authenticate',b'Bearer'),(b'cache-control',b'no-store')]})
        await send({'type':'http.response.body','body':b'Unauthorized'})
