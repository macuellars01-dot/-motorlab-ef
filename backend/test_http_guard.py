import unittest, tempfile
from pathlib import Path
from http_guard import BearerGate, load_token
class GuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_headers(self):
        token=b'x'*43
        for headers, expected in [([],401), ([(b'authorization',b'Bearer wrong')],401), ([(b'authorization',b'Bearer '+token)]*2,401), ([(b'authorization',b'Bearer '+token)],200)]:
            events=[]
            async def send(e): events.append(e)
            async def app(scope,receive,send): await send({'type':'http.response.start','status':200})
            await BearerGate(app,token)({'type':'http','headers':headers},None,send)
            self.assertEqual(events[0]['status'],expected)
    def test_token_file(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'token';p.write_text('short')
            with self.assertRaises(ValueError): load_token(p)
            p.write_text('x'*43+'\n');self.assertEqual(load_token(p),b'x'*43)
